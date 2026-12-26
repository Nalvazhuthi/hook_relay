import { Code, CodeTabs } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable, Steps } from "@/components/docs/elements";
import { INBOX_TYPES, LOCAL_SECRET, LOCAL_TEST, TUNNEL } from "@/components/docs/samples";

export const metadata = docMetadata("testing");

export default function TestingPage() {
  return (
    <DocPage
      slug="testing"
      body={{
        local: (
          <>
            <p>
              You can test the <DocLink to="receiving-webhooks" at="verify">Express receiver</DocLink>{" "}
              without HookRelay and without the internet. A small script signs a webhook, just as
              HookRelay does.
            </p>
            <p>Start your server with a secret you make up:</p>
            <CodeTabs samples={LOCAL_SECRET} />
            <p>
              Then run this script. It needs the <strong>same</strong> secret, so copy the value of the
              variable to the second terminal first:
            </p>
            <Code title="test-webhook.mjs" code={LOCAL_TEST} />
            <p>
              You should see <code>200</code> and then <code>401</code>. The second webhook was changed
              after signing, so your server must refuse it. This check is also a good automated test for
              your project.
            </p>
          </>
        ),
        tunnel: (
          <>
            <p>
              HookRelay can’t reach <code>localhost</code>. A <strong>tunnel</strong> gives your computer
              a temporary public address. Tools such as <code>cloudflared</code> and <code>ngrok</code> do
              this:
            </p>
            <Code title="Terminal" code={TUNNEL} />
            <Steps
              steps={[
                {
                  title: "Create an endpoint",
                  body: (
                    <p>
                      Use the <code>https://</code> address the tunnel shows, followed by{" "}
                      <code>/webhooks/hookrelay</code>.
                    </p>
                  ),
                },
                {
                  title: "Restart your server with the real secret",
                  body: <p>Set <code>HOOKRELAY_WEBHOOK_SECRET</code> to the signing secret of this endpoint.</p>,
                },
                {
                  title: "Send a test event",
                  body: (
                    <p>
                      On Overview, click <strong>Send Test Event</strong> and choose the endpoint. Your
                      server prints the event.
                    </p>
                  ),
                },
              ]}
            />
            <Callout>
              <p>
                While the tunnel runs, anyone who knows the address can reach your server. Stop it when
                you’re done, and delete the endpoint.
              </p>
            </Callout>
          </>
        ),
        inbox: (
          <>
            <p>
              A <strong>Test Inbox</strong> shows exactly what your receivers will get. At first it only
              receives <code>test.event</code>. To see your own types, open the inbox under{" "}
              <strong>Endpoints</strong>, copy its ID from the address bar (it starts with{" "}
              <code>ep_</code>), and add them:
            </p>
            <Code title="Terminal" code={INBOX_TYPES} />
            <p>An inbox and its requests are deleted after 24 hours. Don’t send real customer data to it.</p>
          </>
        ),
        failures: (
          <>
            <p>Find out now what an outage looks like, not on the day it happens:</p>
            <Steps
              steps={[
                {
                  title: "Stop your server, but keep the tunnel",
                  body: <p>Then send a test event.</p>,
                },
                {
                  title: "Look at the event",
                  body: <p>It says <strong>Retrying</strong>, and shows the error of the first attempt.</p>,
                },
                {
                  title: "Start your server again",
                  body: (
                    <p>
                      The next attempt comes by itself. Or open the endpoint and click{" "}
                      <strong>Replay failures</strong> to send it now.
                    </p>
                  ),
                },
                {
                  title: "Send a duplicate",
                  body: (
                    <p>
                      Open the event and click <strong>Replay</strong> on the delivery that succeeded.
                      Your server gets the same <code>webhook-id</code> again. Did it do the work only
                      once?
                    </p>
                  ),
                },
              ]}
            />
          </>
        ),
        environments: (
          <>
            <p>
              Create one workspace for testing and one for production. Each has its own keys, endpoints
              and events, so a test order never reaches the real warehouse.
            </p>
            <DataTable
              head={["Setting in your app", "Testing", "Production"]}
              rows={[
                [<code key="a">HOOKRELAY_API_KEY</code>, "Key of “ShopFlow test”", "Key of “ShopFlow production”"],
                [<code key="b">HOOKRELAY_WEBHOOK_SECRET</code>, "Secret of the test endpoint", "Secret of the production endpoint"],
              ]}
            />
            <p>
              Keys of both workspaces start with <code>hr_live_</code>, so give them clear names and check
              which one you copy.
            </p>
          </>
        ),
      }}
    />
  );
}
