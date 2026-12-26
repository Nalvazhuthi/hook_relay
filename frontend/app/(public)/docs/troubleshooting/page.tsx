import { Code } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { DataTable, Steps } from "@/components/docs/elements";
import { ERROR_BODY, FIND_EVENTS, GET_EVENT } from "@/components/docs/samples";
import StatusBadge from "@/components/ui/StatusBadge";

export const metadata = docMetadata("troubleshooting");

export default function TroubleshootingPage() {
  return (
    <DocPage
      slug="troubleshooting"
      body={{
        find: (
          <>
            <Steps
              steps={[
                {
                  title: "Find the event",
                  body: (
                    <p>
                      Open <strong>Events</strong>, and search for the event ID or type. Not there? Then
                      HookRelay never received it. Look at your app’s logs.
                    </p>
                  ),
                },
                {
                  title: "Read its status",
                  body: <p>With several deliveries, an event shows the one that needs your attention most.</p>,
                },
                {
                  title: "Open it",
                  body: (
                    <p>
                      You see each delivery, each attempt, the receiver’s status code and the start of its
                      answer. The answer often contains the reason.
                    </p>
                  ),
                },
              ]}
            />
            <p>The same with the API:</p>
            <Code title="Failed events of the last day" code={FIND_EVENTS} />
            <Code title="One event with all attempts" code={GET_EVENT} />
          </>
        ),
        statuses: (
          <DataTable
            head={["Status", "Meaning", "What to do"]}
            rows={[
              [<StatusBadge key="a" status="pending" />, "Waiting for the first attempt.", "Nothing. If it stays for more than a minute, check that the worker runs."],
              [<StatusBadge key="b" status="processing" />, "Being sent right now.", "Nothing."],
              [<StatusBadge key="c" status="succeeded" />, "The receiver answered with a 2xx status.", "Nothing."],
              [<StatusBadge key="d" status="retrying" />, "An attempt failed. Another one follows.", "Read the error of the last attempt."],
              [<StatusBadge key="e" status="dead" />, "All attempts failed.", <>Fix the receiver, then <DocLink to="retries" at="replay">replay</DocLink>.</>],
              [<StatusBadge key="f" status="paused" />, "Held, because the endpoint is disabled.", "Enable the endpoint."],
              [<StatusBadge key="g" status="canceled" />, "The endpoint was deleted before this was sent.", "Nothing. It can’t be sent any more."],
              [<StatusBadge key="h" status="no_subscribers" />, "No endpoint wanted this event.", <>See <DocLink to="troubleshooting" at="missing">The webhook never arrived</DocLink>.</>],
            ]}
          />
        ),
        attempts: (
          <DataTable
            head={["Error", "Likely cause", "Fix"]}
            rows={[
              [<><code>HTTP 401</code> or <code>403</code></>, "Your signature check fails, or a login or firewall is in front of the URL.", <>See <DocLink to="troubleshooting" at="signature">below</DocLink>. Let the webhook URL through without a login.</>],
              [<><code>HTTP 404</code> or <code>405</code></>, "The path is wrong, or it doesn’t accept POST.", "Compare the URL with your route, letter by letter."],
              [<><code>HTTP 301</code>, <code>307</code> or <code>308</code></>, "The URL redirects, often because of a slash at the end or “www”.", "Use the final address as the endpoint URL."],
              [<code key="d">HTTP 500</code>, "Your code failed.", "Look at your server’s logs at the time of the attempt."],
              ["No response within 15 seconds", "Your route does slow work before it answers.", <>Save the event and <DocLink to="receiving-webhooks" at="respond">answer first</DocLink>.</>],
              ["Blocked private or reserved IP", "The name points to an address inside a private network.", "Use a public address."],
              ["ENOTFOUND, ECONNREFUSED or a certificate error", "The name is unknown, nothing runs there, or HTTPS isn’t set up correctly.", "Open the URL in a browser on another network."],
            ]}
          />
        ),
        signature: (
          <>
            <p>Go through this list from the top. The first one is the cause most of the time:</p>
            <ol>
              <li>
                <strong>The body was parsed first.</strong> In Express, the webhook route must be above{" "}
                <code>app.use(express.json())</code> and use <code>express.raw()</code>.
              </li>
              <li>
                <strong>It is the wrong secret.</strong> Each endpoint has its own, also in testing and
                production. An API key (<code>hr_live_</code>) is not a signing secret (<code>whsec_</code>).
              </li>
              <li>
                <strong>The secret was copied incompletely.</strong> Look for missing characters, spaces
                or quotes.
              </li>
              <li>
                <strong>The secret was rotated</strong> more than 24 hours ago, and your server still uses
                the old one.
              </li>
              <li>
                <strong>Your server’s clock is wrong.</strong> The time may differ by 5 minutes at most.
              </li>
            </ol>
            <p>
              Still stuck? Run the <DocLink to="testing" at="local">local test</DocLink>. If that works,
              your code is right, and the secret is wrong.
            </p>
          </>
        ),
        missing: (
          <>
            <p>If the event says “No subscribers”, compare the event with the endpoint:</p>
            <ul>
              <li>Is the <strong>type</strong> exactly the same? <code>Order.Created</code> isn’t <code>order.created</code>.</li>
              <li>Is the <strong>customer ID</strong> the same, or missing on both?</li>
              <li>Are both in the same <strong>workspace</strong>? The API key decides where an event goes.</li>
              <li>Did the endpoint exist <strong>before</strong> you sent the event?</li>
            </ul>
            <p>
              After fixing it, send the event again with a new idempotency key. With the old key, you only
              get the first event back.
            </p>
          </>
        ),
        requests: (
          <>
            <p>Each error says what is wrong, in words for you and in a code for your program:</p>
            <Code title="Response" code={ERROR_BODY} />
            <p>
              Check <code>code</code> in your program, not <code>message</code>, because the wording can
              change. Keep the <code>requestId</code>: whoever runs the server can use it to find the
              request. All codes are in the <DocLink to="api" at="errors">API reference</DocLink>.
            </p>
          </>
        ),
      }}
    />
  );
}
