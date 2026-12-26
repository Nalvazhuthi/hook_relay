# HookRelay Quickstart Guide

Get from zero to verified webhook deliveries in 5 minutes. The dashboard has the complete guide, from the first event to production, at [`/docs`](http://localhost:3000/docs).

---

## 1. Create an Account & Workspace
Register or log in at `http://localhost:3000/login` (or via `POST /api/auth/register` and `POST /api/auth/login`), then create a workspace in the dashboard (or via `POST /api/projects`).

## 2. Generate an API Key
Open **API Keys** (`/api-keys`) and click **+ Create API Key** (or call `POST /api/projects/:id/keys`). Copy your `hr_live_...` key: it is only shown once.

## 3. Create a Webhook Endpoint & Subscribe to Events
Register your HTTPS destination URL and subscribe to event types:

```ts
const res = await fetch("http://localhost:4000/v1/endpoints", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.HOOKRELAY_API_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    url: "https://your-app.com/webhooks/hookrelay",
    subscriptions: ["order.created", "payment.succeeded"],
  }),
});

const { endpoint, signingSecret } = await res.json();
// Save signingSecret (whsec_...) securely to verify incoming webhooks
```

## 4. Send an Event (`POST /v1/events`)
Include an `idempotency-key` header so retries never create duplicate events:

```ts
const res = await fetch("http://localhost:4000/v1/events", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.HOOKRELAY_API_KEY}`,
    "idempotency-key": "order-123-created",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    type: "order.created",
    payload: { orderId: "123", total: 49.99 },
  }),
});

console.log(res.status); // 202
console.log(await res.json()); // { eventId: "evt_...", deliveriesCreated: 1 }
```

### Sending to your customers' endpoints
If your customers register their own endpoints, give each endpoint a `customerId` and send the same `customerId` with the event:

```ts
// When creating the endpoint
body: JSON.stringify({ url, subscriptions: ["order.created"], customerId: "cus_123" })

// When sending the event
body: JSON.stringify({ type: "order.created", payload, customerId: "cus_123" })
```

The two must match exactly. An event with a `customerId` reaches only that customer's endpoints, and an event without one reaches only endpoints without one.

## 5. Understanding `202 Accepted`
`POST /v1/events` returns `202 Accepted` immediately after saving the event and queuing deliveries in PostgreSQL. The background worker delivers the webhook asynchronously with automatic retries (`30s`, `2m`, `10m`, `1h`, `6h`, `24h` + jitter).

## 6. Verify Webhook Signatures
HookRelay signs webhooks in the [Standard Webhooks](https://www.standardwebhooks.com/) format, so you can use any of its libraries:

```bash
npm install standardwebhooks
```

```ts
import express from "express";
import { Webhook } from "standardwebhooks";

const app = express();
const webhook = new Webhook(process.env.HOOKRELAY_WEBHOOK_SECRET!);

app.post(
  "/webhooks/hookrelay",
  express.raw({ type: "application/json" }), // the exact bytes, not parsed JSON
  (req, res) => {
    let event;
    try {
      event = webhook.verify(req.body.toString("utf8"), req.headers as Record<string, string>);
    } catch {
      res.status(401).json({ error: "Invalid signature" });
      return;
    }
    // Queue slow work and reply quickly: HookRelay waits up to 15 seconds.
    res.status(200).json({ received: true });
  },
);
```

The dashboard's **API reference** (`/docs/api`) lists every `/v1` route, status and error. This repository also has its own small library without dependencies. See [`sdk/README.md`](../sdk/README.md).

## 7. Test Without a Server (Built-in Test Inbox)
1. Open **Test Inbox** (`/test-inbox`) in the dashboard.
2. Click **+ Create Inbox** to generate a temporary receiver URL (auto-registered for `test.event`).
3. Click **Send Test Event** on Overview and keep **Endpoints subscribed to test.event** (or `POST /v1/events` with `"type": "test.event"`).
4. Watch the request appear live with a `Valid` signature badge, headers, and raw body.

## 8. Troubleshooting
- **400 `Unknown field`:** A field name is misspelled, such as `customer_id` instead of `customerId`. The message suggests the right one.
- **401 Unauthorized:** Check that your `hr_live_...` API key is valid and not revoked.
- **Error replies:** Every error has a `code`, a `message` and a `requestId`, and names the `field` at fault if there is one.
- **409 `idempotency_conflict`:** The `idempotency-key` was already used for an event with a different type, payload or customer. Use a new key for each new event.
- **413 Payload Too Large:** Event payloads are capped at `256 KB`.
- **429 Too Many Requests:** Each workspace can send 50 events a second, with bursts of up to 500. Wait for the number of seconds in the `Retry-After` header.
- **No subscribers:** No endpoint was subscribed to the event type when the event arrived, so nothing was sent.
- **Paused:** The endpoint is disabled. Events that arrive in the meantime are held too, and everything is sent when you enable it. Paused events are deleted with other old data after 30 days. Replays are refused with `409` until then.
- **Dead Letter Queue (`/dlq`):** Exhausted deliveries move to `dead`; fix your endpoint, then replay one delivery (`POST /v1/deliveries/:id/replay`) or every failure from a period, on the endpoint's page or with `POST /v1/endpoints/:id/replay`.
- **Canceled:** The endpoint was deleted before the event was sent. Past events keep their history.
- **409 `rotation_in_progress`:** You rotated this signing secret less than 24 hours ago, and the previous one still works. Rotating again would stop it at once. To do that anyway, send `{"replacePrevious": true}`.

## 9. Handling Webhooks Well
- **Duplicates:** The same event can arrive more than once, for example if your server saved it but its reply got lost. Store each `webhook-id` you have processed and skip repeats.
- **Order:** Events can arrive out of order, because deliveries run in parallel and failed ones are retried later. Don't assume `order.updated` arrives after `order.created`: include a version or time in your payload, or fetch the latest state.
- **Recovering from an outage:** HookRelay retries for about 31 hours and emails you after 5 failures in a row. Once your server works again, replay the failures instead of waiting for the next retry, which can be hours away:

```bash
curl -X POST http://localhost:4000/v1/endpoints/ENDPOINT_ID/replay \
  -H "Authorization: Bearer $HOOKRELAY_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"since":"2026-01-31T09:00:00Z","until":"2026-01-31T12:00:00Z"}'
```

## 10. How Long Data Is Kept
Events and their delivery history are deleted after 30 days (`RETENTION_DAYS`), except those still being delivered. An idempotency key works for as long as its event is kept. Test Inboxes are deleted after 24 hours.
