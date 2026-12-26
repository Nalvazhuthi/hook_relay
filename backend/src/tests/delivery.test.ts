import { dropTestDb } from "./testDb.ts";
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { Webhook } from "standardwebhooks";
import { verifyWebhookSignature } from "../../../sdk/src/index.ts";
import pool from "../config/db.ts";
import { claimNextDelivery, LEASE_SECONDS } from "../queue.ts";
import { sendPendingAlerts } from "../services/alerts.ts";
import {
  ALERT_AFTER_FAILURES,
  DELIVERY_TIMEOUT_MS,
  processDelivery,
  RETRY_DELAYS_SECONDS,
  type DeliveryOptions,
} from "../services/delivery.ts";
import type { Email } from "../services/mailer.ts";
import { encryptSecret } from "../utils/crypto.ts";
import { generateSigningSecret } from "../utils/signing.ts";

// The worker's real code delivers to a real HTTPS server. Only the DNS answer and the
// private-address check are replaced, because the server runs on this machine.
const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url));
const ca = fixture("receiver.crt");
const secret = generateSigningSecret();
const oldSecret = generateSigningSecret();

type Received = { headers: IncomingMessage["headers"]; body: string };
let received: Received[] = [];
let respond: (res: ServerResponse) => void;
let port: number;

const server = https.createServer({ cert: ca, key: fixture("receiver.key") }, (req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    received.push({ headers: req.headers, body });
    respond(res);
  });
});

const options: DeliveryOptions = {
  ca,
  resolve: async () => [{ address: "127.0.0.1", family: 4 }],
  isBlocked: () => false,
};

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
  await pool.query(
    "INSERT INTO users (id, name, email, password, updated_at) VALUES (1, 'O', 'owner@example.com', 'x', NOW())",
  );
  await pool.query(
    "INSERT INTO projects (id, name, slug, user_id, updated_at) VALUES ('p', 'Shop', 'shop', 1, NOW())",
  );
});

after(async () => {
  server.closeAllConnections();
  server.close();
  await pool.end();
  await dropTestDb();
});

beforeEach(async () => {
  received = [];
  respond = (res) => res.end("ok");
  await pool.query("DELETE FROM events");
  await pool.query("DELETE FROM endpoints");
  await pool.query(
    `INSERT INTO endpoints (id, project_id, url, encrypted_secret, updated_at)
     VALUES ('ep', 'p', $1, $2, NOW())`,
    [`https://receiver.example:${port}/hook?x=1`, encryptSecret(secret)],
  );
});

let nextId = 0;
async function addDelivery() {
  const id = `d${++nextId}`;
  await pool.query(
    `INSERT INTO events (id, project_id, type, payload) VALUES ($1, 'p', 'order.created', '{"name":"José"}')`,
    [id],
  );
  await pool.query(
    "INSERT INTO deliveries (id, event_id, endpoint_id, updated_at) VALUES ($1, $1, 'ep', NOW())",
    [id],
  );
  return id;
}

/** Makes the delivery due, then claims and processes it exactly as the worker does. */
async function deliver(id: string, extra: DeliveryOptions = {}) {
  await pool.query("UPDATE deliveries SET next_attempt_at = NOW() - INTERVAL '1 second' WHERE id = $1", [id]);
  const job = await claimNextDelivery(pool, 5);
  assert.equal(job?.id, id);
  await processDelivery(pool, job!, { ...options, ...extra });
  const { rows } = await pool.query(
    `SELECT d.status::text, d.attempt_count, a.status_code, a.error, a.response_body,
            EXTRACT(EPOCH FROM d.next_attempt_at - NOW())::float AS retry_in
     FROM deliveries d
     LEFT JOIN LATERAL (SELECT * FROM delivery_attempts WHERE delivery_id = d.id
                        ORDER BY created_at DESC LIMIT 1) a ON TRUE
     WHERE d.id = $1`,
    [id],
  );
  return rows[0];
}

test("delivers over HTTPS, signed so that standard libraries accept it", async () => {
  const result = await deliver(await addDelivery());
  assert.equal(result.status, "succeeded");
  assert.equal(result.status_code, 200);
  assert.equal(result.response_body, "ok");

  const [{ headers, body }] = received;
  const verified = new Webhook(secret).verify(body, headers as Record<string, string>);
  assert.deepEqual(verified, JSON.parse(body));
  assert.deepEqual(JSON.parse(body).data, { name: "José" });
  verifyWebhookSignature({ payload: body, headers, secret });
  assert.throws(() => verifyWebhookSignature({ payload: `${body} `, headers, secret }));
});

test("numbers and formatting reach the receiver unchanged", async () => {
  const id = await addDelivery();
  const payload = '{"b": 12345678901234567890, "a": 10.00}';
  await pool.query("UPDATE events SET payload = $1, type = $2 WHERE id = $3", [payload, 'odd "type"', id]);
  await deliver(id);
  const [{ headers, body }] = received;
  assert.equal(body, `{"id":"${id}","type":"odd \\"type\\"","data":${payload}}`);
  new Webhook(secret).verify(body, headers as Record<string, string>);
});

test("after rotation both secrets verify until the old one expires", async () => {
  const setOld = (interval: string) =>
    pool.query(
      `UPDATE endpoints SET previous_encrypted_secret = $1,
         previous_secret_expires_at = NOW() + $2::interval`,
      [encryptSecret(oldSecret), interval],
    );
  await setOld("1 hour");
  await deliver(await addDelivery());
  for (const key of [secret, oldSecret]) {
    verifyWebhookSignature({ payload: received[0].body, headers: received[0].headers, secret: key });
  }

  await setOld("-1 minute");
  await deliver(await addDelivery());
  const { body, headers } = received[1];
  verifyWebhookSignature({ payload: body, headers, secret });
  assert.throws(() => verifyWebhookSignature({ payload: body, headers, secret: oldSecret }));
});

test("failures follow the retry schedule and end in the dead letter queue", async () => {
  respond = (res) => res.writeHead(500).end("broken");
  const id = await addDelivery();
  for (const [index, delay] of RETRY_DELAYS_SECONDS.entries()) {
    const result = await deliver(id);
    assert.equal(result.status, "pending");
    assert.equal(result.attempt_count, index + 1);
    assert.equal(result.error, "HTTP 500");
    assert.ok(result.retry_in > delay - 5 && result.retry_in <= delay * 1.1, `${result.retry_in}`);
  }
  assert.equal((await deliver(id)).status, "dead");
});

test("a receiver that never answers is cut off, well before the lease ends", async () => {
  assert.ok(DELIVERY_TIMEOUT_MS < LEASE_SECONDS * 1000 - 5000);
  respond = () => {};
  const started = Date.now();
  const result = await deliver(await addDelivery(), { timeoutMs: 300 });
  assert.ok(Date.now() - started < 2000);
  assert.equal(result.status, "pending");
  assert.match(result.error, /No response within 0.3 seconds/);
});

test("a slow DNS lookup counts towards the same deadline", async () => {
  const result = await deliver(await addDelivery(), {
    timeoutMs: 200,
    resolve: () => new Promise(() => {}),
  });
  assert.match(result.error, /No response within/);
});

test("an endless response is cut off by time, and a huge one by size", async () => {
  let timer: NodeJS.Timeout;
  respond = (res) => {
    res.writeHead(200);
    timer = setInterval(() => res.write("."), 20);
    res.on("close", () => clearInterval(timer));
  };
  let started = Date.now();
  assert.equal((await deliver(await addDelivery(), { timeoutMs: 300 })).status, "succeeded");
  assert.ok(Date.now() - started < 2000);

  let written = 0;
  const closed = new Promise<void>((resolve) => {
    respond = (res) => {
      const pump = () => {
        while (!res.destroyed && written < 500e6) {
          written += 65536;
          if (!res.write(Buffer.alloc(65536, "x"))) return void res.once("drain", pump);
        }
      };
      res.on("close", resolve);
      pump();
    };
  });
  started = Date.now();
  const result = await deliver(await addDelivery());
  await closed;
  assert.equal(result.status, "succeeded");
  assert.equal(result.response_body.length, 1000);
  assert.ok(written < 50e6, `${written} bytes were sent`);
});

test("private addresses, redirects and wrong certificates are never accepted", async () => {
  const blocked = await deliver(await addDelivery(), { isBlocked: undefined });
  assert.match(blocked.error, /Blocked private or reserved IP: 127.0.0.1/);
  const untrusted = await deliver(await addDelivery(), { ca: undefined });
  assert.match(untrusted.error, /self.signed/i);
  assert.equal(received.length, 0);

  respond = (res) => res.writeHead(302, { Location: "http://169.254.169.254/" }).end();
  assert.equal((await deliver(await addDelivery())).error, "HTTP 302");
  assert.equal(received.length, 1);
});

test("repeated failures email the owner once per outage", async () => {
  const sent: Email[] = [];
  const collect = async (email: Email) => void sent.push(email);
  respond = (res) => res.writeHead(503).end();
  for (let i = 1; i < ALERT_AFTER_FAILURES; i++) await deliver(await addDelivery());
  assert.equal(await sendPendingAlerts(pool, collect), 0);

  await deliver(await addDelivery());
  await assert.rejects(
    sendPendingAlerts(pool, async () => {
      throw new Error("mail server down");
    }),
  );
  assert.equal(await sendPendingAlerts(pool, collect), 1, "a failed email is retried");
  assert.equal(sent[0].to, "owner@example.com");
  assert.match(sent[0].subject, /failing.*Shop/);
  assert.match(sent[0].text, /receiver\.example[\s\S]*HTTP 503/);

  await deliver(await addDelivery());
  assert.equal(await sendPendingAlerts(pool, collect), 0, "no repeat during the outage");

  await pool.query("UPDATE endpoints SET failure_alerted_at = NOW() - INTERVAL '25 hours'");
  await deliver(await addDelivery());
  assert.equal(await sendPendingAlerts(pool, collect), 1, "a daily reminder while it lasts");
});

test("a success resets the failure count", async () => {
  respond = (res) => res.writeHead(500).end();
  for (let i = 1; i < ALERT_AFTER_FAILURES; i++) await deliver(await addDelivery());
  respond = (res) => res.end();
  await deliver(await addDelivery());
  respond = (res) => res.writeHead(500).end();
  await deliver(await addDelivery());
  assert.equal(await sendPendingAlerts(pool, async () => {}), 0);
});

test("410 disables the endpoint and tells the owner", async () => {
  const sent: Email[] = [];
  respond = (res) => res.writeHead(410).end();
  const result = await deliver(await addDelivery());
  assert.equal(result.status, "dead");
  const { rows } = await pool.query("SELECT status::text FROM endpoints");
  assert.equal(rows[0].status, "disabled");
  assert.equal(await sendPendingAlerts(pool, async (email) => void sent.push(email)), 1);
  assert.match(sent[0].subject, /disabled an endpoint in Shop/);
});

test("deleting an endpoint during a delivery does no harm", async () => {
  respond = (res) => {
    void pool.query("DELETE FROM endpoints").then(() => res.end());
  };
  assert.equal(await deliver(await addDelivery()), undefined);
});
