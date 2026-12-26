import Checklist from "@/components/docs/Checklist";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { DataTable, Steps } from "@/components/docs/elements";

export const metadata = docMetadata("go-live");

export default function GoLivePage() {
  return (
    <DocPage
      slug="go-live"
      body={{
        checklist: (
          <>
            <h3>Your app, which sends events</h3>
            <Checklist
              name="sender"
              items={[
                { id: "workspace", title: "Production has its own workspace", text: <>See <DocLink to="testing" at="environments">Keep testing and production apart</DocLink>.</> },
                { id: "key", title: "The API key is only on the server", text: "It comes from an environment variable, and isn’t in Git." },
                { id: "idempotency", title: "Every event has an idempotency key", text: <>It is the same for each retry. See <DocLink to="sending-events" at="idempotency">idempotency keys</DocLink>.</> },
                { id: "retry", title: "Failed requests are sent again", text: <>On <code>429</code>, <code>5xx</code> and no answer. See <DocLink to="sending-events" at="errors">Handle errors and retry</DocLink>.</> },
                { id: "after", title: "Events are sent after your data is saved", text: <>Or with an <DocLink to="sending-events" at="transactions">outbox</DocLink>.</> },
                { id: "private", title: "Payloads contain no secrets", text: "No passwords, tokens or card numbers." },
              ]}
            />
            <h3>Your server, which receives webhooks</h3>
            <Checklist
              name="receiver"
              items={[
                { id: "verify", title: "It refuses a wrong signature", text: <>Prove it with the <DocLink to="testing" at="local">local test</DocLink>: <code>401</code> for the changed webhook.</> },
                { id: "fast", title: "It answers within a second or two", text: "Slow work happens afterwards." },
                { id: "duplicates", title: "The same webhook twice does no harm", text: <>Replay a delivery that succeeded, and check. See <DocLink to="receiving-webhooks" at="duplicates">duplicates</DocLink>.</> },
                { id: "order", title: "It copes with events in the wrong order", text: <>See <DocLink to="receiving-webhooks" at="order">order</DocLink>.</> },
              ]}
            />
            <h3>Your team</h3>
            <Checklist
              name="team"
              items={[
                { id: "email", title: "Failure emails reach someone", text: "The email address of the account is confirmed, and somebody reads it." },
                { id: "practice", title: "You have practised an outage", text: <>Stop the receiver, watch the retries, start it and replay. See <DocLink to="testing" at="failures">Practise a failure</DocLink>.</> },
                { id: "first", title: "The first real event succeeded", text: "Send one, and open it under Events." },
              ]}
            />
          </>
        ),
        limits: (
          <>
            <DataTable
              head={["Limit", "Value", "What happens above it"]}
              rows={[
                ["Payload size", "256 KB", <code key="a">413 payload_too_large</code>],
                ["Events for each workspace", "50 a second, with bursts of up to 500", <code key="b">429 rate_limited</code>],
                ["Time for a receiver to answer", "15 seconds", "The attempt fails and is retried"],
                ["Requests at once to one endpoint", "5", "The others wait their turn"],
                ["Attempts for each delivery", "7, in about 31 hours", "It moves to the Dead Letter Queue"],
                ["Stored part of a receiver’s answer", "1,000 characters", "The rest is dropped"],
                ["How long events are kept", "30 days", "They are deleted, with their history"],
                ["How long a Test Inbox lives", "24 hours", "It is deleted"],
              ]}
            />
            <p>
              Whoever runs your HookRelay server can change some of these. See{" "}
              <DocLink to="self-hosting" at="settings">Settings</DocLink>.
            </p>
            <p>
              Five requests at once also limit how fast one endpoint gets its events. If it needs 200
              milliseconds to answer, that is about 25 events a second. Fast answers make it faster.
            </p>
          </>
        ),
        incident: (
          <Steps
            steps={[
              { title: "See how big it is", body: <p>Overview shows how many deliveries are retrying and dead, and which endpoints fail.</p> },
              { title: "Read one failed attempt", body: <p>Use the <DocLink to="troubleshooting" at="attempts">table of errors</DocLink> to find the cause.</p> },
              { title: "Need time? Disable the endpoint", body: <p>New events are held, and don’t use up their retries.</p> },
              { title: "Fix it, and send a test event", body: <p>Enable the endpoint first if you disabled it.</p> },
              { title: "Replay the outage", body: <p>Open the endpoint and <DocLink to="retries" at="replay">replay the failures</DocLink> since it began.</p> },
            ]}
          />
        ),
      }}
    />
  );
}
