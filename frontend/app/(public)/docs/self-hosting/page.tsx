import { Code } from "@/components/docs/Code";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable } from "@/components/docs/elements";
import { HOST_ADMIN, HOST_MANUAL, HOST_START } from "@/components/docs/samples";

export const metadata = docMetadata("self-hosting");

export default function SelfHostingPage() {
  return (
    <DocPage
      slug="self-hosting"
      body={{
        parts: (
          <>
            <p>
              Does someone else run HookRelay for you? Then skip this page. Otherwise, these four parts
              must run:
            </p>
            <DataTable
              head={["Part", "Job", "If it stops"]}
              rows={[
                ["Database (PostgreSQL)", "Stores everything", "Nothing works"],
                ["API, port 4000", "Accepts events and serves the dashboard", "Apps can’t send events"],
                ["Worker", "Sends webhooks, retries and emails, and deletes old data", "Events are saved, but nothing is sent"],
                ["Dashboard, port 3000", "The website, with this guide", "Webhooks continue"],
              ]}
            />
          </>
        ),
        start: (
          <>
            <p>With Docker, from the main folder of the project:</p>
            <Code title="Terminal" code={HOST_START} />
            <p>
              The first command creates the settings files with random secrets. Without Docker, you need
              Node.js 22.18 or later, and a PostgreSQL database. Run the same first command, set{" "}
              <code>DATABASE_URL</code> in <code>backend/.env</code>, then:
            </p>
            <Code title="Terminal" code={HOST_MANUAL} />
            <p>
              Sign up in the dashboard. Then make yourself an admin, from <code>backend/</code>, to manage
              users and see the health of all deliveries:
            </p>
            <Code title="Terminal" code={HOST_ADMIN} />
          </>
        ),
        public: (
          <>
            <ul>
              <li>Put a proxy with HTTPS, such as Caddy or nginx, in front of the API and the dashboard. Don’t make the database public.</li>
              <li>Set <code>APP_URL</code> and <code>PUBLIC_API_URL</code> to the public addresses.</li>
              <li>Set <code>TRUST_PROXY_HOPS</code> to the number of proxies. Otherwise sign-in limits treat all visitors as one.</li>
              <li>Set <code>SMTP_URL</code> and <code>MAIL_FROM</code>. Without them, no failure alerts or password resets are sent.</li>
            </ul>
            <Callout title="Changed PUBLIC_API_URL?">
              <p>The dashboard contains this address, so build it again.</p>
            </Callout>
          </>
        ),
        settings: (
          <>
            <DataTable
              head={["Setting", "Default", "What it does"]}
              rows={[
                [<code key="a">DATABASE_URL</code>, "Required", "Where the database is."],
                [<code key="b">JWT_SECRET</code>, "Required", "Signs sign-in sessions. Changing it signs everyone out."],
                [<code key="c">ENCRYPTION_KEY</code>, "Required", "Encrypts signing secrets. At least 32 characters."],
                [<code key="d">RETENTION_DAYS</code>, "30", "How long events are kept."],
                [<code key="e">EVENT_RATE_PER_SECOND</code>, "50", "Events a second for each workspace."],
                [<code key="f">EVENT_RATE_BURST</code>, "500", "How many may come at once."],
                [<code key="g">WORKER_CONCURRENCY</code>, "50", "Deliveries one worker sends at once."],
                [<code key="h">ENDPOINT_CONCURRENCY</code>, "5", "Deliveries at once to one endpoint. Keep it well below the number above."],
                [<code key="i">SECRET_ROTATION_GRACE_HOURS</code>, "24", "How long an old signing secret keeps working."],
              ]}
            />
            <p>
              They go in <code>backend/.env</code>. With Docker, put them in <code>.env</code>. Settings
              that aren’t listed in <code>docker-compose.yml</code> yet, such as the limits, must also be
              added there under <code>backend-env</code>.
            </p>
          </>
        ),
        operate: (
          <>
            <Callout tone="warning" title="Back up two things">
              <p>
                The database, and <code>ENCRYPTION_KEY</code>. Without the key, a database backup can’t
                give back the signing secrets, and every endpoint needs a new one. Keep the two in
                different places.
              </p>
            </Callout>
            <ul>
              <li>
                <strong>Updates:</strong> back up, get the new version, run <code>npm run migrate</code>,
                then restart. Docker runs the migration for you.
              </li>
              <li>
                <strong>Monitoring:</strong> <code>GET /health</code> on the API checks the API and the
                database, but not the worker. The Admin page warns when deliveries wait too long.
              </li>
              <li>
                <strong>More load:</strong> you can run several workers and API servers with the same
                database. They share the work and the limits.
              </li>
              <li>
                <strong>Stopping:</strong> give the worker 30 seconds to finish what it is sending.
              </li>
            </ul>
          </>
        ),
      }}
    />
  );
}
