import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable, Steps } from "@/components/docs/elements";

export const metadata = docMetadata("security");

export default function SecurityPage() {
  return (
    <DocPage
      slug="security"
      body={{
        secrets: (
          <>
            <DataTable
              head={["", "API key", "Signing secret"]}
              rows={[
                ["Starts with", <code key="a">hr_live_</code>, <code key="b">whsec_</code>],
                ["Proves", "That a request to HookRelay is from your app", "That a webhook is from HookRelay"],
                ["Used by", "The app that sends events", "The server that receives webhooks"],
                ["Belongs to", "One workspace", "One endpoint"],
                ["If stolen", "Someone can send events, read them and change your endpoints", "Someone can fake webhooks to that endpoint"],
              ]}
            />
            <ul>
              <li>Keep both in environment variables or a secret manager, not in your code or in Git.</li>
              <li>Never send either to a browser or a mobile app.</li>
              <li>Use a separate API key for each app that sends events. Then you can revoke one without stopping the others.</li>
            </ul>
          </>
        ),
        leaked: (
          <>
            <h3>An API key</h3>
            <Steps
              steps={[
                { title: "Create a new key", body: <p>Under <strong>API Keys</strong>. Both keys work for now.</p> },
                { title: "Use it in your app", body: <p>Then check that new events arrive.</p> },
                { title: "Revoke the old key", body: <p>It stops working at once.</p> },
                { title: "Look around", body: <p>Check Events and Endpoints for anything you don’t know.</p> },
              ]}
            />
            <p>Is someone using the key right now? Then revoke it first, and accept a short interruption.</p>
            <h3>A signing secret</h3>
            <p>
              Normally the old secret keeps working for 24 hours. After a theft, that is too long. The old
              secret is dropped at once when you rotate <strong>twice</strong>: rotate, then rotate again
              with <code>{`{"replacePrevious": true}`}</code>. Give the newest secret to your receiver
              immediately. Until then, it refuses webhooks, and HookRelay retries them.
            </p>
          </>
        ),
        receiver: (
          <ul>
            <li><strong>Verify every request</strong> before you use anything in it, also in testing.</li>
            <li>
              <strong>Check the timestamp.</strong> Otherwise someone could record a real webhook and send
              it again later. The library does this for you.
            </li>
            <li>
              <strong>Treat the data with care.</strong> A valid signature shows who sent it, not that the
              values make sense.
            </li>
            <li>
              <strong>Don’t rely on IP addresses.</strong> HookRelay has no fixed list of them. The
              signature is the proof.
            </li>
          </ul>
        ),
        built_in: (
          <>
            <ul>
              <li>API keys are stored as hashes, so nobody can read them, not even in the database.</li>
              <li>Signing secrets are encrypted in the database.</li>
              <li>Webhooks are only sent over HTTPS, with a valid certificate.</li>
              <li>
                Webhooks can’t be aimed at private networks. The address is checked again for each
                attempt.
              </li>
              <li>Workspaces are separate, and <DocLink to="customers">customer IDs</DocLink> must match exactly.</li>
            </ul>
            <Callout tone="warning" title="Payloads are readable">
              <p>
                They are stored as they are, so that you can inspect them. Anyone with access to your
                account can read them until they are deleted, after 30 days by default. Don’t put secrets
                in them.
              </p>
            </Callout>
          </>
        ),
      }}
    />
  );
}
