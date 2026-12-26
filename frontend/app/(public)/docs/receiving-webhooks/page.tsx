import { Code, CodeTabs } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable, Steps } from "@/components/docs/elements";
import {
  INBOX_TABLE,
  INSTALL_RECEIVER,
  PROCESS_WEBHOOKS,
  RECEIVER,
  SAVE_WEBHOOK,
  VERIFY_BY_HAND,
  WEBHOOK_REQUEST,
} from "@/components/docs/samples";

export const metadata = docMetadata("receiving-webhooks");

export default function ReceivingWebhooksPage() {
  return (
    <DocPage
      slug="receiving-webhooks"
      body={{
        request: (
          <>
            <p>HookRelay sends an ordinary <code>POST</code> request:</p>
            <Code title="Request" code={WEBHOOK_REQUEST} />
            <DataTable
              head={["Part", "Meaning"]}
              rows={[
                [<code key="a">webhook-id</code>, "The event’s ID. It stays the same for each retry."],
                [<code key="b">webhook-timestamp</code>, "When this attempt was sent, in seconds since 1970."],
                [<code key="c">webhook-signature</code>, "Proof that HookRelay sent exactly this body."],
                [<code key="d">data</code>, <>Your payload. <code>id</code> and <code>type</code> are next to it.</>],
              ]}
            />
            <p>A good receiver does four things, in this order:</p>
            <Steps
              steps={[
                { title: "Verify", body: <p>Check the signature. Refuse the request if it is wrong.</p> },
                { title: "Save", body: <p>Store the event, unless you already have it.</p> },
                { title: "Answer", body: <p>Return <code>200</code> right away.</p> },
                { title: "Work", body: <p>Do the real work afterwards, in the background.</p> },
              ]}
            />
          </>
        ),
        verify: (
          <>
            <p>
              Your URL is public, so anyone can send requests to it. The signature shows which ones are
              real. You check it with the endpoint’s <strong>signing secret</strong>, which starts with{" "}
              <code>whsec_</code>. HookRelay shows it once, when you{" "}
              <DocLink to="endpoints" at="create">create the endpoint</DocLink>.
            </p>
            <Code title="Terminal" code={INSTALL_RECEIVER} />
            <CodeTabs samples={RECEIVER} />
            <p>
              Set <code>HOOKRELAY_WEBHOOK_SECRET</code> to the signing secret before you start the
              server. No endpoint yet? <DocLink to="testing" at="local">Test your receiver locally</DocLink>{" "}
              with a secret you make up.
            </p>
            <Callout tone="warning" title="Verify the exact text that arrived">
              <p>
                The signature covers every character of the body. If your framework turns it into an
                object and you turn that back into text, spaces or the order of fields can change, and the
                check fails. This is the most common problem with webhooks.
              </p>
            </Callout>
          </>
        ),
        "other-languages": (
          <>
            <p>
              HookRelay follows the open{" "}
              <a href="https://www.standardwebhooks.com/">Standard Webhooks</a> format, which has
              libraries for many languages. You can also check it yourself in a few lines:
            </p>
            <CodeTabs samples={VERIFY_BY_HAND} />
            <p>The recipe is the same everywhere:</p>
            <ol>
              <li>Refuse the request if <code>webhook-timestamp</code> is more than 5 minutes off.</li>
              <li>Remove <code>whsec_</code> from the secret and decode the rest as base64. That is the key.</li>
              <li>Join the ID, the timestamp and the raw body with dots: <code>id.timestamp.body</code>.</li>
              <li>Sign that with HMAC-SHA256, and encode the result as base64.</li>
              <li>
                Compare it with each signature in the header, without the <code>v1,</code> in front. Use
                a comparison that takes constant time.
              </li>
            </ol>
            <DataTable
              head={["Framework", "How to get the raw body"]}
              rows={[
                ["Flask", <code key="a">request.get_data()</code>],
                ["FastAPI", <code key="b">await request.body()</code>],
                ["Django", <code key="c">request.body</code>],
              ]}
            />
          </>
        ),
        respond: (
          <>
            <p>
              HookRelay waits <strong>15 seconds</strong> for an answer. After that, the attempt has
              failed and will be repeated, even if your code was still working on it. So save the event,
              answer, and do slow work later.
            </p>
            <DataTable
              head={["Your answer", "What HookRelay does"]}
              rows={[
                [<><code>200</code> to <code>299</code></>, "Done. The text of the answer doesn’t matter."],
                [<code key="b">410</code>, <>Stops and <DocLink to="retries" at="gone">disables the endpoint</DocLink>.</>],
                ["Anything else, or none", <><DocLink to="retries" at="schedule">Tries again later</DocLink>. This includes redirects, which HookRelay doesn’t follow.</>],
              ]}
            />
            <Callout tone="tip">
              <p>
                Answer <code>200</code> for event types you don’t know, and ignore them. An error would
                only bring them back.
              </p>
            </Callout>
          </>
        ),
        duplicates: (
          <>
            <p>
              The same event can arrive twice. For example, you saved it, but your answer got lost on the
              way. Both have the same <code>webhook-id</code>, so let your database refuse the second
              one:
            </p>
            <Code title="PostgreSQL" code={INBOX_TABLE} />
            <Code title="In your route" code={SAVE_WEBHOOK} />
            <p>
              This table is also your to-do list. A second program takes the events from it one by one.
              If it stops halfway, nothing is lost:
            </p>
            <Code title="worker.mjs" code={PROCESS_WEBHOOKS} />
            <Callout title="A smaller project?">
              <p>
                If the work is quick and safe to repeat, such as setting an order to “paid”, you can do
                it directly in the route and skip the table.
              </p>
            </Callout>
          </>
        ),
        order: (
          <>
            <p>
              <code>order.refunded</code> can arrive before <code>order.created</code>, because one of
              them may have needed a retry. Two ways to deal with it:
            </p>
            <ul>
              <li>
                <strong>Compare times.</strong> Put <code>updatedAt</code> in the payload, and ignore an
                event that is older than what you have.
              </li>
              <li>
                <strong>Ask for the current state.</strong> Treat the event as a hint that something
                changed, then fetch the order from the sender’s API.
              </li>
            </ul>
          </>
        ),
      }}
    />
  );
}
