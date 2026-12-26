# @hookrelay/verify

Checks that a webhook came from HookRelay. It has no dependencies and works with the [Standard Webhooks](https://www.standardwebhooks.com/) format, so you can also use any of that project's libraries instead.

## Install

The package is not on npm yet. To install something today, use `npm install standardwebhooks`, which verifies the same signatures. Or build this one from this repository, then install the file in your app:

```bash
cd sdk
npm install
npm pack
cd /path/to/your-app
npm install /path/to/hook_relay/sdk/hookrelay-verify-0.2.0.tgz
```

> **Changed in 0.2.0:** the signing key is now the base64-decoded part of the secret after `whsec_`, as Standard Webhooks defines. Version 0.1.0 rejects webhooks signed this way, so update it.

## Express Example

```ts
import express from "express";
import { verifyWebhookSignature } from "@hookrelay/verify";

const app = express();

app.post(
  "/webhooks/hookrelay",
  express.raw({ type: "application/json" }),
  (req, res) => {
    try {
      verifyWebhookSignature({
        payload: req.body,
        headers: req.headers,
        secret: process.env.HOOKRELAY_WEBHOOK_SECRET!,
      });
      res.status(200).json({ received: true });
    } catch {
      res.status(401).json({ error: "Invalid signature" });
    }
  },
);
```

## Next.js App Router Example

```ts
import { verifyWebhookSignature } from "@hookrelay/verify";

export async function POST(req: Request) {
  const rawBody = await req.text();
  try {
    verifyWebhookSignature({
      payload: rawBody,
      headers: Object.fromEntries(req.headers.entries()),
      secret: process.env.HOOKRELAY_WEBHOOK_SECRET!,
    });
    return Response.json({ received: true });
  } catch {
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  }
}
```

## Important Notes
- **Raw body:** Always pass the exact raw `Buffer` or `string` body—never `JSON.stringify(req.body)`.
- **Replay protection:** Timestamp tolerance defaults to `300` seconds. Store `webhook-id` in your database to ignore duplicate deliveries within that window.
