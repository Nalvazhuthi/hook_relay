import { API_BASE } from "@/lib/apiBase";

// Every code sample in the guide. They are kept together so that they can be run as they are.

const curl = (method: string, path: string, body?: string, headers: string[] = []) =>
  [
    `curl${method === "GET" ? "" : ` -X ${method}`} "${API_BASE}${path}"`,
    `  -H "Authorization: Bearer $HOOKRELAY_API_KEY"`,
    ...(body ? [`  -H "Content-Type: application/json"`] : []),
    ...headers.map((header) => `  -H "${header}"`),
    ...(body ? [`  -d '${body}'`] : []),
  ].join(" \\\n");

export const SET_KEY = {
  "macOS / Linux / Git Bash": `export HOOKRELAY_API_KEY="hr_live_paste_your_key_here"`,
  PowerShell: `$env:HOOKRELAY_API_KEY = "hr_live_paste_your_key_here"`,
};

export const QUICKSTART_SEND = {
  curl: curl("POST", "/v1/events", `{"type":"test.event","payload":{"message":"Hello, webhooks!"}}`),
  "Node.js": `// send.mjs, run it with: node send.mjs
const response = await fetch("${API_BASE}/v1/events", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.HOOKRELAY_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    type: "test.event",
    payload: { message: "Hello, webhooks!" },
  }),
});

console.log(response.status, await response.json());`,
  Python: `# send.py, run it with: python send.py
import json, os, urllib.request

request = urllib.request.Request(
    "${API_BASE}/v1/events",
    method="POST",
    headers={
        "Authorization": f"Bearer {os.environ['HOOKRELAY_API_KEY']}",
        "Content-Type": "application/json",
    },
    data=json.dumps({
        "type": "test.event",
        "payload": {"message": "Hello, webhooks!"},
    }).encode(),
)

with urllib.request.urlopen(request) as response:
    print(response.status, response.read().decode())`,
};

export const QUICKSTART_RESPONSE = `202 Accepted
{
  "eventId": "evt_5f0c...",
  "deliveriesCreated": 1
}`;

export const SEND_ORDER = {
  curl: curl(
    "POST",
    "/v1/events",
    `{"type":"order.created","payload":{"orderId":"1042","total":4999,"currency":"EUR"}}`,
    ["Idempotency-Key: order-1042-created"],
  ),
  "Node.js": `const response = await fetch("${API_BASE}/v1/events", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.HOOKRELAY_API_KEY}\`,
    "Content-Type": "application/json",
    "Idempotency-Key": "order-1042-created",
  },
  body: JSON.stringify({
    type: "order.created",
    payload: { orderId: "1042", total: 4999, currency: "EUR" },
  }),
});`,
  Python: `import json, os, urllib.request

request = urllib.request.Request(
    "${API_BASE}/v1/events",
    method="POST",
    headers={
        "Authorization": f"Bearer {os.environ['HOOKRELAY_API_KEY']}",
        "Content-Type": "application/json",
        "Idempotency-Key": "order-1042-created",
    },
    data=json.dumps({
        "type": "order.created",
        "payload": {"orderId": "1042", "total": 4999, "currency": "EUR"},
    }).encode(),
)
response = urllib.request.urlopen(request)`,
};

export const SEND_HELPER = {
  "Node.js": `// hookrelay.mjs
import { setTimeout as sleep } from "node:timers/promises";

const API = process.env.HOOKRELAY_URL ?? "${API_BASE}";

export async function sendEvent({ idempotencyKey, ...event }, maxTries = 4) {
  for (let attempt = 1; ; attempt += 1) {
    let response;
    try {
      response = await fetch(\`\${API}/v1/events\`, {
        method: "POST",
        headers: {
          Authorization: \`Bearer \${process.env.HOOKRELAY_API_KEY}\`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      // No answer. The event may or may not be saved, so try again with the same key.
      if (attempt === maxTries) throw error;
    }

    if (response?.ok) return response.json();

    const worthRetrying = !response || response.status === 429 || response.status >= 500;
    if (!worthRetrying || attempt === maxTries) {
      const error = await response.json().catch(() => ({}));
      throw new Error(\`HookRelay \${response.status} \${error.code}: \${error.message}\`);
    }

    const seconds = Number(response?.headers.get("retry-after")) || 2 ** attempt;
    await sleep(seconds * 1000);
  }
}`,
  Python: `# hookrelay.py
import json, os, time, urllib.error, urllib.request

API = os.environ.get("HOOKRELAY_URL", "${API_BASE}")


def send_event(event, idempotency_key, max_tries=4):
    for attempt in range(1, max_tries + 1):
        request = urllib.request.Request(
            f"{API}/v1/events",
            method="POST",
            headers={
                "Authorization": f"Bearer {os.environ['HOOKRELAY_API_KEY']}",
                "Content-Type": "application/json",
                "Idempotency-Key": idempotency_key,
            },
            data=json.dumps(event).encode(),
        )
        seconds = 2 ** attempt
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            worth_retrying = error.code == 429 or error.code >= 500
            if not worth_retrying or attempt == max_tries:
                raise RuntimeError(f"HookRelay {error.code}: {error.read().decode()}")
            seconds = int(error.headers.get("Retry-After") or seconds)
        except OSError:
            # No answer. The event may or may not be saved, so try again with the same key.
            if attempt == max_tries:
                raise
        time.sleep(seconds)`,
};

export const USE_HELPER = {
  "Node.js": `import { sendEvent } from "./hookrelay.mjs";

await sendEvent({
  type: "order.created",
  payload: { orderId: "1042", total: 4999, currency: "EUR" },
  idempotencyKey: "order-1042-created",
});`,
  Python: `from hookrelay import send_event

send_event(
    {
        "type": "order.created",
        "payload": {"orderId": "1042", "total": 4999, "currency": "EUR"},
    },
    idempotency_key="order-1042-created",
)`,
};

export const OUTBOX = `-- Once: a table for events that still have to be sent
CREATE TABLE event_outbox (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key     text  NOT NULL UNIQUE,
  type    text  NOT NULL,
  payload jsonb NOT NULL
);

-- For each order: both rows are saved, or neither
BEGIN;
INSERT INTO orders (id, total) VALUES ('1042', 4999);
INSERT INTO event_outbox (key, type, payload)
VALUES ('order-1042-created', 'order.created', '{"orderId":"1042","total":4999}');
COMMIT;`;

export const WEBHOOK_REQUEST = `POST /webhooks/hookrelay HTTP/1.1
Content-Type: application/json
webhook-id: evt_5f0c...
webhook-timestamp: 1769850000
webhook-signature: v1,K5oZfzN95Z9UVu1EsfQmfVNQhnkZ2pj9o9NDN/H/pI4=

{"id":"evt_5f0c...","type":"order.created","data":{"orderId":"1042","total":4999,"currency":"EUR"}}`;

export const INSTALL_RECEIVER = `npm install express standardwebhooks`;

export const RECEIVER = {
  Express: `// server.mjs, run it with: node server.mjs
import express from "express";
import { Webhook } from "standardwebhooks";

const app = express();
const webhook = new Webhook(process.env.HOOKRELAY_WEBHOOK_SECRET);

app.post(
  "/webhooks/hookrelay",
  // Keeps the exact bytes. Put this route above any app.use(express.json()).
  express.raw({ type: "application/json" }),
  (req, res) => {
    let event;
    try {
      event = webhook.verify(req.body.toString("utf8"), req.headers);
    } catch {
      return res.status(401).json({ error: "Invalid signature" });
    }

    console.log("Received", event.type, event.data);
    res.status(200).json({ received: true });
  },
);

app.listen(3001, () => console.log("Listening on http://localhost:3001"));`,
  "Next.js": `// app/webhooks/hookrelay/route.js
import { Webhook } from "standardwebhooks";

export async function POST(request) {
  const webhook = new Webhook(process.env.HOOKRELAY_WEBHOOK_SECRET);
  const body = await request.text(); // the exact text, not request.json()

  let event;
  try {
    event = webhook.verify(body, Object.fromEntries(request.headers));
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  }

  console.log("Received", event.type, event.data);
  return Response.json({ received: true });
}`,
};

export const VERIFY_BY_HAND = {
  Python: `import base64, hashlib, hmac, time


def is_genuine(body: bytes, headers, secret: str) -> bool:
    message_id = headers.get("webhook-id", "")
    timestamp = headers.get("webhook-timestamp", "")
    signatures = headers.get("webhook-signature", "")

    # Refuse old requests, so a recorded one can't be sent again later.
    if not timestamp.isdigit() or abs(time.time() - int(timestamp)) > 300:
        return False

    key = base64.b64decode(secret.removeprefix("whsec_"))
    signed = f"{message_id}.{timestamp}.".encode() + body
    digest = hmac.new(key, signed, hashlib.sha256).digest()
    expected = "v1," + base64.b64encode(digest).decode()

    # There are two signatures for a while after you change the secret.
    return any(hmac.compare_digest(expected, item) for item in signatures.split(" "))`,
  "Node.js": `import crypto from "node:crypto";

export function isGenuine(body, headers, secret) {
  const id = headers["webhook-id"];
  const timestamp = headers["webhook-timestamp"];
  const signatures = headers["webhook-signature"] ?? "";

  // Refuse old requests, so a recorded one can't be sent again later.
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= 300)) return false;

  const key = Buffer.from(secret.replace("whsec_", ""), "base64");
  const digest = crypto
    .createHmac("sha256", key)
    .update(\`\${id}.\${timestamp}.\`)
    .update(body)
    .digest("base64");
  const expected = Buffer.from(\`v1,\${digest}\`);

  // There are two signatures for a while after you change the secret.
  return signatures.split(" ").some((item) => {
    const received = Buffer.from(item);
    return received.length === expected.length && crypto.timingSafeEqual(received, expected);
  });
}`,
};

export const INBOX_TABLE = `CREATE TABLE received_webhooks (
  id           text PRIMARY KEY,   -- the webhook-id
  type         text        NOT NULL,
  data         jsonb       NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);`;

export const SAVE_WEBHOOK = `// In the route, after verify(). "db" is a pg Pool.
await db.query(
  \`INSERT INTO received_webhooks (id, type, data)
   VALUES ($1, $2, $3)
   ON CONFLICT (id) DO NOTHING\`, // a repeat changes nothing
  [event.id, event.type, JSON.stringify(event.data)],
);
res.status(200).json({ received: true });`;

export const PROCESS_WEBHOOKS = `// worker.mjs, runs next to your server
import { setTimeout as sleep } from "node:timers/promises";

export async function processNext(db, handle) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      \`SELECT * FROM received_webhooks
       WHERE processed_at IS NULL
       ORDER BY received_at LIMIT 1
       FOR UPDATE SKIP LOCKED\`, // lets you run several workers
    );
    if (rows[0]) {
      await handle(rows[0], client); // use this client for your changes
      await client.query(
        "UPDATE received_webhooks SET processed_at = now() WHERE id = $1",
        [rows[0].id],
      );
    }
    await client.query("COMMIT");
    return rows.length > 0;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function run(db, handle) {
  for (;;) {
    const found = await processNext(db, handle).catch((error) => {
      console.error("Webhook failed, trying again soon:", error);
      return false;
    });
    if (!found) await sleep(1000);
  }
}`;

export const CREATE_ENDPOINT = curl(
  "POST",
  "/v1/endpoints",
  `{"url":"https://your-app.com/webhooks/hookrelay","subscriptions":["order.created","order.refunded"]}`,
);
export const CREATE_ENDPOINT_RESPONSE = `201 Created
{
  "endpoint": {
    "id": "ep_8c1d...",
    "url": "https://your-app.com/webhooks/hookrelay",
    "status": "active",
    "subscriptions": ["order.created", "order.refunded"],
    ...
  },
  "signingSecret": "whsec_..."
}`;
export const CHANGE_TYPES = curl(
  "PATCH",
  "/v1/endpoints/ep_YOUR_ENDPOINT",
  `{"subscriptions":["order.created","order.refunded","order.shipped"]}`,
);
export const PAUSE_ENDPOINT = curl("PATCH", "/v1/endpoints/ep_YOUR_ENDPOINT", `{"status":"disabled"}`);
export const ROTATE_SECRET = curl("POST", "/v1/endpoints/ep_YOUR_ENDPOINT/rotate-secret");
export const DELETE_ENDPOINT = curl("DELETE", "/v1/endpoints/ep_YOUR_ENDPOINT");

export const CUSTOMER_ENDPOINT = curl(
  "POST",
  "/v1/endpoints",
  `{"url":"https://shop-a.com/webhooks","subscriptions":["order.created"],"customerId":"shop_a"}`,
);
export const CUSTOMER_EVENT = curl(
  "POST",
  "/v1/events",
  `{"type":"order.created","customerId":"shop_a","payload":{"orderId":"2001"}}`,
  ["Idempotency-Key: order-2001-created"],
);
export const CUSTOMER_LIST = curl("GET", "/v1/endpoints?customerId=shop_a");

export const LOCAL_SECRET = {
  "macOS / Linux / Git Bash": `export HOOKRELAY_WEBHOOK_SECRET="whsec_$(node -p "crypto.randomBytes(24).toString('base64')")"
node server.mjs`,
  PowerShell: `$env:HOOKRELAY_WEBHOOK_SECRET = "whsec_" + (node -p "crypto.randomBytes(24).toString('base64')")
node server.mjs`,
};

export const LOCAL_TEST = `// test-webhook.mjs, run it with the same HOOKRELAY_WEBHOOK_SECRET as your server
import { Webhook } from "standardwebhooks";

const webhook = new Webhook(process.env.HOOKRELAY_WEBHOOK_SECRET);
const id = "evt_local_test";
const body = JSON.stringify({ id, type: "order.created", data: { orderId: "1042" } });

async function post(signedBody) {
  const now = new Date();
  const response = await fetch("http://localhost:3001/webhooks/hookrelay", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": String(Math.floor(now.getTime() / 1000)),
      "webhook-signature": webhook.sign(id, now, signedBody),
    },
    body,
  });
  return response.status;
}

console.log("Genuine webhook, expect 200:", await post(body));
console.log("Changed webhook, expect 401:", await post(body.replace("1042", "9999")));`;

export const TUNNEL = `cloudflared tunnel --url http://localhost:3001`;

export const INBOX_TYPES = curl(
  "PATCH",
  "/v1/endpoints/ep_YOUR_INBOX",
  `{"subscriptions":["test.event","order.created"]}`,
);

export const LIST_DEAD = curl("GET", "/v1/deliveries?status=dead");
export const REPLAY_ONE = curl("POST", "/v1/deliveries/dlv_YOUR_DELIVERY/replay");
export const REPLAY_PERIOD = curl(
  "POST",
  "/v1/endpoints/ep_YOUR_ENDPOINT/replay",
  `{"since":"2026-01-31T09:00:00Z","until":"2026-01-31T12:00:00Z"}`,
);

export const GET_EVENT = curl("GET", "/v1/events/evt_YOUR_EVENT");
export const FIND_EVENTS = curl("GET", "/v1/events?status=dead&range=24h");
export const ERROR_BODY = `400 Bad Request
{
  "code": "invalid_request",
  "message": "Unknown field \\"customer_id\\". Did you mean \\"customerId\\"?",
  "field": "customer_id",
  "requestId": "req_..."
}`;

export const HOST_START = `node scripts/create-env.mjs
docker compose up --build`;
export const HOST_MANUAL = `# backend/
npm install
npm run migrate
npm run dev      # the API
npm run worker   # the delivery worker, in a second terminal

# frontend/
npm install
npm run dev      # the dashboard`;
export const HOST_ADMIN = `npm run make-admin -- you@example.com`;
