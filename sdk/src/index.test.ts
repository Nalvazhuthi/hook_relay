import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { verifyWebhookSignature, WebhookVerificationError } from "./index.ts";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";

function sign(id: string, ts: string, body: string, secret = SECRET) {
  const sig = crypto
    .createHmac("sha256", Buffer.from(secret.replace("whsec_", ""), "base64"))
    .update(`${id}.${ts}.${body}`)
    .digest("base64");
  return `v1,${sig}`;
}

test("verifies valid signature with string and Buffer payloads", () => {
  const id = "evt_123";
  const ts = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({ orderId: "42" });
  const sig = sign(id, ts, body);

  assert.doesNotThrow(() =>
    verifyWebhookSignature({
      payload: body,
      headers: {
        "webhook-id": id,
        "webhook-timestamp": ts,
        "webhook-signature": sig,
      },
      secret: SECRET,
    }),
  );

  assert.doesNotThrow(() =>
    verifyWebhookSignature({
      payload: Buffer.from(body, "utf8"),
      headers: {
        "Webhook-Id": id,
        "Webhook-Timestamp": ts,
        "Webhook-Signature": `v1,invalid ${sig}`,
      },
      secret: SECRET,
    }),
  );
});

test("rejects tampered body, wrong secret, and expired timestamp", () => {
  const id = "evt_123";
  const ts = Math.floor(Date.now() / 1000).toString();
  const body = '{"ok":true}';
  const sig = sign(id, ts, body);

  assert.throws(
    () =>
      verifyWebhookSignature({
        payload: '{"ok":false}',
        headers: {
          "webhook-id": id,
          "webhook-timestamp": ts,
          "webhook-signature": sig,
        },
        secret: SECRET,
      }),
    WebhookVerificationError,
  );

  assert.throws(
    () =>
      verifyWebhookSignature({
        payload: body,
        headers: {
          "webhook-id": id,
          "webhook-timestamp": ts,
          "webhook-signature": sig,
        },
        secret: "whsec_d3JvbmctbGVuZ3RoLWJ1dC12YWxpZC1rZXkh",
      }),
    WebhookVerificationError,
  );

  const oldTs = (Math.floor(Date.now() / 1000) - 600).toString();
  assert.throws(
    () =>
      verifyWebhookSignature({
        payload: body,
        headers: {
          "webhook-id": id,
          "webhook-timestamp": oldTs,
          "webhook-signature": sign(id, oldTs, body),
        },
        secret: SECRET,
      }),
    WebhookVerificationError,
  );
});

test("rejects future timestamps, missing headers, and handles array headers", () => {
  const id = "evt_456";
  const now = Math.floor(Date.now() / 1000);
  const futureTs = (now + 600).toString();
  const body = '{"ok":true}';

  assert.throws(
    () =>
      verifyWebhookSignature({
        payload: body,
        headers: {
          "webhook-id": id,
          "webhook-timestamp": futureTs,
          "webhook-signature": sign(id, futureTs, body),
        },
        secret: SECRET,
      }),
    WebhookVerificationError,
  );

  assert.throws(
    () =>
      verifyWebhookSignature({
        payload: body,
        headers: {
          "webhook-id": id,
          "webhook-timestamp": "not-a-number",
          "webhook-signature": "v1,abc",
        },
        secret: SECRET,
      }),
    WebhookVerificationError,
  );

  const validTs = now.toString();
  assert.doesNotThrow(() =>
    verifyWebhookSignature({
      payload: body,
      headers: {
        "webhook-id": [id],
        "webhook-timestamp": [validTs],
        "webhook-signature": [sign(id, validTs, body)],
      },
      secret: SECRET,
    }),
  );
});

test("matches the published Standard Webhooks example", () => {
  assert.equal(
    sign("msg_p5jXN8AQM9LWM0D4loKWxJek", "1614265330", '{"test": 2432232314}'),
    "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
  );
});

test("rejects a secret that holds no key", () => {
  assert.throws(
    () =>
      verifyWebhookSignature({
        payload: "{}",
        headers: {
          "webhook-id": "evt_1",
          "webhook-timestamp": Math.floor(Date.now() / 1000).toString(),
          "webhook-signature": "v1,abc",
        },
        secret: "whsec_",
      }),
    /Invalid signing secret/,
  );
});
