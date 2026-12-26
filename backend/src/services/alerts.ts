import type { Pool } from "pg";
import { appUrl } from "../config/env.ts";
import type { SendEmail } from "./mailer.ts";

type Alert = {
  id: string;
  url: string;
  kind: "failing" | "disabled";
  consecutive_failures: number;
  failing_since: Date | null;
  project_name: string;
  email: string;
  last_error: string | null;
};

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

function toEmail(alert: Alert) {
  const link = `${appUrl()}/endpoints/${alert.id}`;
  const workspace = oneLine(alert.project_name);
  const reason = alert.last_error ? `Latest error: ${oneLine(alert.last_error)}\n` : "";
  if (alert.kind === "disabled") {
    return {
      to: alert.email,
      subject: `HookRelay disabled an endpoint in ${workspace}`,
      text: `This endpoint replied "410 Gone", which means it no longer wants webhooks, so HookRelay disabled it:

${alert.url}

New events are held and sent once you enable it. If this was a mistake, fix the endpoint, enable it, then replay the failed deliveries:
${link}
`,
    };
  }
  return {
    to: alert.email,
    subject: `Webhooks are failing for an endpoint in ${workspace}`,
    text: `The last ${alert.consecutive_failures} deliveries to this endpoint failed:

${alert.url}

${alert.failing_since ? `Failing since: ${alert.failing_since.toUTCString()}\n` : ""}${reason}
HookRelay keeps retrying each delivery for about 31 hours. After you fix the endpoint, you can replay the failed deliveries right away:
${link}
`,
  };
}

/** Emails owners about endpoints flagged by the worker. Returns the number sent. */
export async function sendPendingAlerts(pool: Pool, sendEmail: SendEmail): Promise<number> {
  let sent = 0;
  for (;;) {
    // Clearing the flag first means two workers never send the same alert.
    const { rows } = await pool.query<Alert>(
      `WITH due AS (
         SELECT id, pending_alert FROM endpoints
         WHERE pending_alert IS NOT NULL
         ORDER BY id LIMIT 1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE endpoints ep
       SET pending_alert = NULL
       FROM due, projects p, users u
       WHERE ep.id = due.id AND p.id = ep.project_id AND u.id = p.user_id
       RETURNING ep.id, ep.url, due.pending_alert AS kind, ep.consecutive_failures,
                 ep.failing_since, p.name AS project_name, u.email,
                 (SELECT da.error FROM delivery_attempts da
                  INNER JOIN deliveries d ON d.id = da.delivery_id
                  WHERE d.endpoint_id = ep.id AND da.error IS NOT NULL
                  ORDER BY da.created_at DESC LIMIT 1) AS last_error`,
    );
    const alert = rows[0];
    if (!alert) return sent;
    try {
      await sendEmail(toEmail(alert));
      sent += 1;
    } catch (err) {
      // Put it back, so the next run tries again.
      await pool.query(
        "UPDATE endpoints SET pending_alert = COALESCE(pending_alert, $2) WHERE id = $1",
        [alert.id, alert.kind],
      );
      throw err;
    }
  }
}
