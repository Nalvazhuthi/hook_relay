import { Code } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { DataTable } from "@/components/docs/elements";
import { ERROR_BODY, WEBHOOK_REQUEST } from "@/components/docs/samples";
import { API_BASE } from "@/lib/apiBase";
import { ERRORS, SECTIONS, STATUSES, type Operation } from "./reference";

export const metadata = docMetadata("api");

function Operations({ of }: { of: "events" | "endpoints" | "deliveries" }) {
  const operations = SECTIONS.find((section) => section.id === of)?.operations ?? [];
  return operations.map((operation) => (
    <OperationCard key={operation.method + operation.path} operation={operation} />
  ));
}

function OperationCard({ operation }: { operation: Operation }) {
  return (
    <article className="space-y-3 border-t border-border pt-6 first:border-0 first:pt-0">
      <h3>{operation.summary}</h3>
      <p className="break-all font-mono text-sm text-foreground">
        <span className="font-semibold text-primary">{operation.method}</span> {operation.path}
      </p>
      {operation.fields && (
        <DataTable
          head={["Field", "Description"]}
          rows={operation.fields.map((field) => [
            <span key="name">
              <code>{field.name}</code>
              {field.required && <span className="block text-xs text-muted">Required</span>}
            </span>,
            field.description,
          ])}
        />
      )}
      {operation.example && <Code title="Request" code={operation.example} />}
      {operation.response && <Code title="Response" code={operation.response} />}
      {operation.notes && (
        <ul>
          {operation.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </article>
  );
}

export default function ApiReferencePage() {
  return (
    <DocPage
      slug="api"
      body={{
        basics: (
          <>
            <Code title="Address and key" code={`${API_BASE}/v1\nAuthorization: Bearer hr_live_...`} />
            <ul>
              <li>An API key belongs to one workspace. Create it under API Keys, and keep it on your server.</li>
              <li>Send and receive JSON. Unknown fields are refused, so typing mistakes don’t go unnoticed.</li>
              <li>Each workspace can send 50 events a second, with bursts of up to 500.</li>
              <li>
                Lists return <code>nextCursor</code>. Pass it as <code>cursor</code> to get the next page.
                It is <code>null</code> on the last one.
              </li>
            </ul>
          </>
        ),
        events: <Operations of="events" />,
        endpoints: <Operations of="endpoints" />,
        deliveries: <Operations of="deliveries" />,
        webhooks: (
          <>
            <Code title="Request" code={WEBHOOK_REQUEST} />
            <p>
              <DocLink to="receiving-webhooks">Receive webhooks</DocLink> explains how to verify and
              answer it. <DocLink to="retries" at="schedule">The retry schedule</DocLink> shows what
              happens after a failure.
            </p>
          </>
        ),
        statuses: (
          <>
            <p>An event shows the status of the delivery that needs the most attention.</p>
            <DataTable
              head={["Status", "Meaning"]}
              rows={STATUSES.map(([status, meaning]) => [<code key={status}>{status}</code>, meaning])}
            />
          </>
        ),
        errors: (
          <>
            <Code title="Response" code={ERROR_BODY} />
            <DataTable
              head={["Status", "code", "Meaning"]}
              rows={ERRORS.map(([status, code, meaning]) => [status, <code key={code}>{code}</code>, meaning])}
            />
          </>
        ),
      }}
    />
  );
}
