import Link from "next/link";
import { Code, CodeTabs } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout } from "@/components/docs/elements";
import { QUICKSTART_RESPONSE, QUICKSTART_SEND, SET_KEY } from "@/components/docs/samples";
import { API_BASE } from "@/lib/apiBase";

export const metadata = docMetadata("quickstart");

export default function QuickstartPage() {
  return (
    <DocPage
      slug="quickstart"
      body={{
        account: (
          <>
            <p>
              <Link href="/register">Create an account</Link>. You’re signed in right away. Then click{" "}
              <strong>Create Workspace</strong> and give it a name, such as “ShopFlow test”.
            </p>
          </>
        ),
        key: (
          <>
            <p>
              HookRelay now shows your first API key. It starts with <code>hr_live_</code>. Copy it,
              because it is <strong>shown only once</strong>. If you lose it, create another one under{" "}
              <strong>API Keys</strong>.
            </p>
            <p>Put the key in your terminal, so the commands below can use it:</p>
            <CodeTabs samples={SET_KEY} />
            <Callout tone="warning" title="Keep the key on your server">
              <p>
                Anyone with this key can send events and change endpoints. Never put it in a web page, a
                mobile app or Git.
              </p>
            </Callout>
          </>
        ),
        inbox: (
          <>
            <p>
              A webhook needs somewhere to go. Before you write a server, let HookRelay catch it: open{" "}
              <strong>Test Inbox</strong> and click <strong>+ Create Inbox</strong>.
            </p>
            <p>
              You now have a temporary endpoint. It receives events of the type <code>test.event</code>{" "}
              and shows you everything about them. It disappears after 24 hours.
            </p>
          </>
        ),
        send: (
          <>
            <p>Run this in the same terminal:</p>
            <CodeTabs samples={QUICKSTART_SEND} />
            <Callout title="On Windows?">
              <p>
                Use the Node.js or Python tab. The <code>curl</code> commands in this guide are written
                for macOS, Linux and Git Bash.
              </p>
            </Callout>
            <p>You should see:</p>
            <Code title="Response" code={QUICKSTART_RESPONSE} />
            <p>
              <code>deliveriesCreated</code> is the number of endpoints that will receive the event. If
              it is <code>0</code>, there is no Test Inbox in this workspace, or the type isn’t exactly{" "}
              <code>test.event</code>.
            </p>
            <p>
              If you get <code>401</code>, the key is missing or wrong. If nothing answers, check that
              HookRelay’s API runs at <code>{API_BASE}</code>.
            </p>
          </>
        ),
        look: (
          <>
            <p>Go back to Test Inbox. Your webhook appears within a few seconds. Look at:</p>
            <ul>
              <li><strong>The “Valid” badge:</strong> the signature is correct, so the request is genuine.</li>
              <li>
                <strong>Payload:</strong> HookRelay wraps your data. It is in <code>data</code>, next to
                the event’s <code>id</code> and <code>type</code>.
              </li>
              <li><strong>Headers:</strong> the ones that start with <code>webhook-</code> are for checking the signature.</li>
            </ul>
            <p>
              Now open <strong>Events</strong> and click your event. It says <strong>Succeeded</strong>,
              and shows the attempt and the answer. This is where you look when something goes wrong.
            </p>
          </>
        ),
        next: (
          <>
            <p>That was a complete round trip. Next, replace the two ends with your own code:</p>
            <ol>
              <li><DocLink to="sending-events">Send events</DocLink> from your app.</li>
              <li><DocLink to="receiving-webhooks">Receive webhooks</DocLink> on your own server.</li>
              <li><DocLink to="testing">Test both</DocLink>, also when things fail.</li>
              <li>Work through the <DocLink to="go-live">Go live</DocLink> checklist.</li>
            </ol>
          </>
        ),
      }}
    />
  );
}
