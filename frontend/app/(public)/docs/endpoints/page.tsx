import { Code } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable, Steps } from "@/components/docs/elements";
import {
  CHANGE_TYPES,
  CREATE_ENDPOINT,
  CREATE_ENDPOINT_RESPONSE,
  DELETE_ENDPOINT,
  PAUSE_ENDPOINT,
  ROTATE_SECRET,
} from "@/components/docs/samples";

export const metadata = docMetadata("endpoints");

export default function EndpointsPage() {
  return (
    <DocPage
      slug="endpoints"
      body={{
        create: (
          <>
            <p>
              In the dashboard, open <strong>Endpoints</strong> and click <strong>Add Endpoint</strong>
              . Enter the URL and the event types, then save the signing secret. Your code can do the
              same:
            </p>
            <Code title="Terminal" code={CREATE_ENDPOINT} />
            <Code title="Response" code={CREATE_ENDPOINT_RESPONSE} />
            <Callout tone="warning" title="Save the signing secret now">
              <p>
                It is shown only once. Your receiver needs it to{" "}
                <DocLink to="receiving-webhooks" at="verify">verify webhooks</DocLink>. Each endpoint has
                its own.
              </p>
            </Callout>
            <p>
              Check that it works: click <strong>Send Test Event</strong> on Overview and choose the
              endpoint. It gets a real, signed webhook of the type <code>test.event</code>, even if it
              isn’t subscribed to it.
            </p>
          </>
        ),
        rules: (
          <>
            <ul>
              <li>It must start with <code>https://</code> and have a valid certificate.</li>
              <li>It must be reachable from the internet. <code>localhost</code> and private addresses are refused.</li>
              <li>It must be the final address, because redirects aren’t followed.</li>
              <li>It must not contain a username or password.</li>
            </ul>
            <p>
              Want deliveries on your own computer? Use a{" "}
              <DocLink to="testing" at="tunnel">tunnel</DocLink>.
            </p>
          </>
        ),
        subscriptions: (
          <>
            <p>
              An endpoint only receives the event types on its list, and needs at least one. Names must
              match exactly: <code>order.created</code> doesn’t cover <code>order.created.eu</code>, and
              there are no wildcards such as <code>order.*</code>.
            </p>
            <p>To change the list, send the complete new one:</p>
            <Code title="Terminal" code={CHANGE_TYPES} />
            <p>The change applies to events you send from now on.</p>
          </>
        ),
        pause: (
          <>
            <p>
              Disable an endpoint while its server is being moved or repaired. Events aren’t lost: they
              are <strong>held</strong>, and sent when you enable it again.
            </p>
            <Code title="Terminal" code={PAUSE_ENDPOINT} />
            <p>
              Set <code>status</code> to <code>active</code> to continue. In the dashboard, use{" "}
              <strong>Disable</strong> and <strong>Enable</strong>.
            </p>
            <Callout tone="warning">
              <p>
                Held events are deleted when they get too old, after 30 days by default. Don’t leave an
                endpoint disabled for longer.
              </p>
            </Callout>
          </>
        ),
        rotate: (
          <>
            <p>
              You can replace a signing secret without losing a webhook. For 24 hours, HookRelay signs
              each webhook with both the old and the new secret, so either one works.
            </p>
            <Steps
              steps={[
                {
                  title: "Create the new secret",
                  body: (
                    <>
                      <p>
                        Open the endpoint and click <strong>Rotate Signing Secret</strong>, or use the
                        API:
                      </p>
                      <Code title="Terminal" code={ROTATE_SECRET} />
                    </>
                  ),
                },
                {
                  title: "Give it to your receiver within 24 hours",
                  body: <p>Change <code>HOOKRELAY_WEBHOOK_SECRET</code> and restart your server.</p>,
                },
                {
                  title: "Check",
                  body: <p>Send a test event, and see that it succeeds. The old secret then stops by itself.</p>,
                },
              ]}
            />
            <p>
              Has someone stolen the old secret? Then don’t wait 24 hours. See{" "}
              <DocLink to="security" at="leaked">If a secret leaks</DocLink>.
            </p>
          </>
        ),
        delete: (
          <>
            <Code title="Terminal" code={DELETE_ENDPOINT} />
            <DataTable
              head={["What", "After deleting"]}
              rows={[
                ["Deliveries that are waiting", "Canceled. They will never be sent."],
                ["Failed deliveries", "Can’t be replayed any more."],
                ["Past events", "Stay, with their history."],
              ]}
            />
            <p>You can’t undo this. If you may need the endpoint again, disable it instead.</p>
          </>
        ),
      }}
    />
  );
}
