import type { Pool } from "pg";
import { publicApiUrl } from "../config/env.ts";

const BATCH_SIZE = 1000;

/** Deletes in batches, so a large cleanup never holds long locks. */
async function deleteInBatches(pool: Pool, table: string, condition: string, values: unknown[]) {
  let total = 0;
  for (;;) {
    const { rowCount } = await pool.query(
      `DELETE FROM ${table} WHERE id IN (
         SELECT t.id FROM ${table} t WHERE ${condition} LIMIT ${BATCH_SIZE}
       )`,
      values,
    );
    total += rowCount ?? 0;
    if ((rowCount ?? 0) < BATCH_SIZE) return total;
  }
}

/** Removes data that is past its stated lifetime. Safe to run in several workers. */
export async function removeExpiredData(pool: Pool, retentionDays: number) {
  // Deliveries and attempts go with their event. Events still being delivered stay.
  const events = await deleteInBatches(
    pool,
    "events",
    `t.created_at < NOW() - make_interval(days => $1)
     AND NOT EXISTS (
       SELECT 1 FROM deliveries d
       INNER JOIN endpoints ep ON ep.id = d.endpoint_id
       WHERE d.event_id = t.id
         AND (d.status = 'processing' OR (d.status = 'pending' AND ep.status = 'active'))
     )`,
    [retentionDays],
  );

  // An inbox's endpoint stays, disabled, while any delivery history still refers to it.
  await pool.query(
    `UPDATE endpoints SET status = 'disabled', updated_at = NOW()
     WHERE status = 'active'
       AND id IN (SELECT endpoint_id FROM test_inboxes WHERE expires_at < NOW())`,
  );
  // Without subscriptions, no more events are held for them.
  await pool.query(
    `DELETE FROM subscriptions
     WHERE endpoint_id IN (SELECT endpoint_id FROM test_inboxes WHERE expires_at < NOW())`,
  );
  const inboxes = await deleteInBatches(pool, "test_inboxes", "t.expires_at < NOW()", []);
  await deleteInBatches(
    pool,
    "endpoints",
    `t.status = 'disabled' AND (t.deleted_at IS NOT NULL OR starts_with(t.url, $1))
     AND NOT EXISTS (SELECT 1 FROM test_inboxes ti WHERE ti.endpoint_id = t.id)
     AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.endpoint_id = t.id)`,
    [`${publicApiUrl()}/inbox/inb_`],
  );

  await pool.query("DELETE FROM user_tokens WHERE expires_at < NOW()");
  // Every limit has refilled completely after a day.
  await pool.query("DELETE FROM rate_limits WHERE updated_at < NOW() - INTERVAL '1 day'");
  await pool.query(
    `UPDATE endpoints
     SET previous_encrypted_secret = NULL, previous_secret_expires_at = NULL, updated_at = NOW()
     WHERE previous_secret_expires_at <= NOW()`,
  );
  return { events, inboxes };
}
