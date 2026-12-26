"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheckIcon, ZapIcon } from "@/assets/svgExport";

const CURL_EXAMPLE = `curl -X POST http://localhost:4000/v1/events \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "idempotency-key: order-123-created" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "order.created",
    "payload": { "orderId": "123", "total": 49.99 }
  }'`;

const VERIFY_EXAMPLE = `import crypto from "node:crypto";

export function verifyWebhook(req, signingSecret) {
  const id = req.headers["webhook-id"];
  const timestamp = req.headers["webhook-timestamp"];
  const signature = req.headers["webhook-signature"]; // "v1,<base64>"

  // 1. Reject old requests (> 5 minutes)
  const ageSeconds = Math.floor(Date.now() / 1000) - Number(timestamp);
  if (Math.abs(ageSeconds) > 300) {
    throw new Error("Timestamp too old");
  }

  // 2. Compute expected HMAC-SHA256 signature
  const rawBody = JSON.stringify(req.body);
  const expected = crypto
    .createHmac("sha256", signingSecret)
    .update(\`\${id}.\${timestamp}.\${rawBody}\`)
    .digest("base64");

  // 3. Compare safely
  const actual = signature?.replace("v1,", "") ?? "";
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}`;

export default function DocsPage() {
  const [copied, setCopied] = useState<"curl" | "verify" | null>(null);

  const handleCopy = (type: "curl" | "verify", text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(type);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Documentation
        </h1>
        <p className="mt-1 text-sm text-muted">
          Quick-start guide to sending events, receiving webhooks, and verifying
          signatures
        </p>
      </div>

      {/* 3-Step Overview */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            step: "1",
            title: "Get an API Key",
            desc: "Generate a project API key to authenticate your backend.",
            href: "/api-keys",
            cta: "Go to API Keys →",
          },
          {
            step: "2",
            title: "Add an Endpoint",
            desc: "Register your HTTPS URL and subscribe to event types.",
            href: "/endpoints",
            cta: "Go to Endpoints →",
          },
          {
            step: "3",
            title: "Send an Event",
            desc: "POST to /v1/events and track deliveries in real time.",
            href: "/events",
            cta: "View Events →",
          },
        ].map((item) => (
          <div
            key={item.step}
            className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5"
          >
            <div>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {item.step}
              </span>
              <h2 className="mt-3 text-sm font-semibold text-foreground">
                {item.title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {item.desc}
              </p>
            </div>
            <Link
              href={item.href}
              className="mt-4 text-xs font-medium text-primary hover:underline"
            >
              {item.cta}
            </Link>
          </div>
        ))}
      </div>

      {/* Code Examples Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Sending an Event */}
        <div className="flex flex-col rounded-xl border border-border bg-surface p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ZapIcon className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                1. Send an Event
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleCopy("curl", CURL_EXAMPLE)}
              className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-muted transition hover:bg-surface-muted hover:text-foreground"
            >
              {copied === "curl" ? "Copied!" : "Copy"}
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Include an{" "}
            <code className="font-mono text-foreground">idempotency-key</code>{" "}
            header so network retries never create duplicate events.
          </p>
          <pre className="mt-4 flex-1 overflow-x-auto rounded-lg border border-border bg-surface-muted/50 p-4 font-mono text-xs text-foreground">
            {CURL_EXAMPLE}
          </pre>
        </div>

        {/* Verifying Signatures */}
        <div className="flex flex-col rounded-xl border border-border bg-surface p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheckIcon className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                2. Verify Webhook Signatures
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleCopy("verify", VERIFY_EXAMPLE)}
              className="rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-muted transition hover:bg-surface-muted hover:text-foreground"
            >
              {copied === "verify" ? "Copied!" : "Copy"}
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Every delivery includes{" "}
            <code className="font-mono text-foreground">webhook-id</code>,{" "}
            <code className="font-mono text-foreground">webhook-timestamp</code>
            , and{" "}
            <code className="font-mono text-foreground">webhook-signature</code>
            . Verify using your{" "}
            <code className="font-mono text-foreground">whsec_...</code> secret.
          </p>
          <pre className="mt-4 flex-1 overflow-x-auto rounded-lg border border-border bg-surface-muted/50 p-4 font-mono text-xs text-foreground">
            {VERIFY_EXAMPLE}
          </pre>
        </div>
      </div>

      {/* Best Practices */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          3. Best Practices for Receivers
        </h2>
        <div className="mt-3 grid gap-4 text-xs text-muted sm:grid-cols-3">
          <div>
            <p className="font-semibold text-foreground">Respond quickly</p>
            <p className="mt-1">
              Return a <code className="font-mono">2xx</code> status within 15
              seconds, or HookRelay will time out and retry.
            </p>
          </div>
          <div>
            <p className="font-semibold text-foreground">Handle duplicates</p>
            <p className="mt-1">
              Store <code className="font-mono">webhook-id</code> to ignore
              duplicate deliveries (at-least-once guarantee).
            </p>
          </div>
          <div>
            <p className="font-semibold text-foreground">Replay from DLQ</p>
            <p className="mt-1">
              Exhausted deliveries move to the{" "}
              <Link href="/dlq" className="text-primary hover:underline">
                Dead Letter Queue
              </Link>{" "}
              for one-click replay.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
