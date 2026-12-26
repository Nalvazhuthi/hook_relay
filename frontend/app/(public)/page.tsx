import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "HookRelay | Reliable webhooks for small SaaS teams",
  description:
    "Send one API request and HookRelay signs, delivers and retries your webhooks, and tells you when an endpoint is failing.",
};

const FEATURES = [
  {
    title: "Retries that outlast an outage",
    text: "Failed deliveries are retried 6 times over about 31 hours. After that they wait for you, and you can replay a whole outage at once.",
  },
  {
    title: "One slow receiver can't hold up the rest",
    text: "Each endpoint gets its own share of delivery slots, so an endpoint that stops responding doesn't delay the others.",
  },
  {
    title: "You hear about failures first",
    text: "We email you when an endpoint keeps failing, or when it's switched off because it replied that it's gone.",
  },
  {
    title: "Signatures your customers can check",
    text: "Every webhook is signed in the Standard Webhooks format, which has ready-made libraries for most languages.",
  },
  {
    title: "Kept separate for each customer",
    text: "Give an endpoint a customer ID, and events for one customer never reach another customer's endpoint.",
  },
  {
    title: "Try it without a server",
    text: "Create a Test Inbox and see the headers, body and signature of each webhook as it arrives.",
  },
];

const STEPS = [
  ["Add an endpoint", "Enter the HTTPS address that should receive webhooks, and choose its event types."],
  ["Send an event", "Make one API request. HookRelay saves the event before it replies, so nothing is lost if a receiver is down."],
  ["See what happened", "Every attempt is recorded with its status, response and timing."],
];

const EXAMPLE = `curl -X POST https://your-hookrelay-api/v1/events \\
  -H "Authorization: Bearer $HOOKRELAY_API_KEY" \\
  -H "Idempotency-Key: order-1042-created" \\
  -H "Content-Type: application/json" \\
  -d '{
    "type": "order.created",
    "payload": { "orderId": "1042" }
  }'`;

export default function LandingPage() {
  return (
    <div className="space-y-20 py-8 sm:py-14">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Send webhooks your customers can rely on
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted">
            Your app sends one request. HookRelay signs it, delivers it to every
            subscribed endpoint, retries when something fails and shows you what
            happened.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:brightness-110"
            >
              Create an account
            </Link>
            <Link
              href="/docs"
              className="rounded-lg border border-border bg-surface px-5 py-2.5 text-sm font-medium transition hover:bg-surface-muted"
            >
              Read the docs
            </Link>
          </div>
        </div>
        <pre className="overflow-x-auto rounded-xl border border-border bg-surface p-5 font-mono text-xs leading-relaxed">
          <code>{EXAMPLE}</code>
        </pre>
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">How it works</h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-3">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="border-t-2 border-primary pt-4">
              <h3 className="text-sm font-semibold">
                {index + 1}. {title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">What you get</h2>
        <dl className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title}>
              <dt className="text-sm font-semibold">{feature.title}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-muted">{feature.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
