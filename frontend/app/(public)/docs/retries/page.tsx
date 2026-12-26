import { Code } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable } from "@/components/docs/elements";
import { LIST_DEAD, REPLAY_ONE, REPLAY_PERIOD } from "@/components/docs/samples";

export const metadata = docMetadata("retries");

export default function RetriesPage() {
  return (
    <DocPage
      slug="retries"
      body={{
        failure: (
          <>
            <p>An attempt has failed when the receiver:</p>
            <ul>
              <li>answers with anything other than <code>200</code> to <code>299</code>, including a redirect,</li>
              <li>doesn’t answer within 15 seconds,</li>
              <li>can’t be reached, or has an invalid HTTPS certificate.</li>
            </ul>
            <p>Other endpoints aren’t affected. Each delivery is retried on its own.</p>
          </>
        ),
        schedule: (
          <>
            <p>
              HookRelay waits longer after each failure. Short problems are solved quickly, and a server
              in trouble isn’t flooded.
            </p>
            <DataTable
              head={["Attempt", "Wait before it", "Time since the first"]}
              rows={[
                ["1", "None", "0"],
                ["2", "30 seconds", "30 seconds"],
                ["3", "2 minutes", "2.5 minutes"],
                ["4", "10 minutes", "12.5 minutes"],
                ["5", "1 hour", "About 1 hour 13 minutes"],
                ["6", "6 hours", "About 7 hours 13 minutes"],
                ["7", "24 hours", "About 31 hours 13 minutes"],
              ]}
            />
            <p>
              Up to 10% is added to each wait at random, so that many failed deliveries don’t all return
              at the same moment.
            </p>
          </>
        ),
        alerts: (
          <>
            <p>
              After <strong>5 failures in a row</strong> at one endpoint, HookRelay emails the owner of
              the workspace. While the problem lasts, you get at most one email a day for each endpoint.
              One success resets the count.
            </p>
            <p>
              The emails go to the address of your account. Check under <strong>Settings</strong> that it
              is correct and confirmed.
            </p>
          </>
        ),
        dlq: (
          <>
            <p>
              A delivery that fails 7 times becomes <strong>Dead</strong> and moves to the{" "}
              <strong>Dead Letter Queue</strong>. Nothing more happens until you replay it. It is deleted
              together with its event, after 30 days by default.
            </p>
            <p>Your code can check the queue too. An empty list is good news:</p>
            <Code title="Terminal" code={LIST_DEAD} />
          </>
        ),
        replay: (
          <>
            <p>
              Fix the receiver first. Then don’t wait for the next retry, which can be a day away: open
              the endpoint, choose the period of the outage, and click <strong>Replay failures</strong>.
              This covers dead deliveries and those still waiting for a retry.
            </p>
            <Code title="Terminal" code={REPLAY_PERIOD} />
            <p>To send a single delivery again, use its <strong>Replay</strong> button, or:</p>
            <Code title="Terminal" code={REPLAY_ONE} />
            <p>
              A replay starts the retry schedule from the beginning. The webhook has the same{" "}
              <code>webhook-id</code> as before, so a receiver that{" "}
              <DocLink to="receiving-webhooks" at="duplicates">handles duplicates</DocLink> is safe.
            </p>
            <Callout title="Is the endpoint disabled?">
              <p>Then a replay is refused with <code>409 endpoint_disabled</code>. Enable it first.</p>
            </Callout>
          </>
        ),
        gone: (
          <p>
            A receiver can answer <code>410 Gone</code> to say “never send me anything again”. HookRelay
            then disables the endpoint right away, without retries, and emails the owner. The delivery
            goes to the Dead Letter Queue. Only use <code>410</code> if you mean it. For a temporary
            problem, <code>503</code> is right.
          </p>
        ),
      }}
    />
  );
}
