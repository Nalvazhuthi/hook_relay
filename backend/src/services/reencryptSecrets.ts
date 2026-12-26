import pg from "pg";
import { reencryptSecret } from "../utils/crypto.ts";

/**
 * Moves stored signing secrets to the current ENCRYPTION_KEY. Safe to run repeatedly.
 * Older versions encrypted them with JWT_SECRET. To change ENCRYPTION_KEY later, set
 * PREVIOUS_ENCRYPTION_KEY to the old value while running this.
 */
export async function reencryptAllSecrets(client: pg.ClientBase, oldKeys: string[]) {
  await client.query("BEGIN");
  try {
    const { rows } = await client.query<{
      id: string;
      encrypted_secret: string;
      previous_encrypted_secret: string | null;
    }>(
      "SELECT id, encrypted_secret, previous_encrypted_secret FROM endpoints WHERE deleted_at IS NULL ORDER BY id FOR UPDATE",
    );
    let updated = 0;
    for (const row of rows) {
      let secret: string | null;
      let previous: string | null = null;
      try {
        secret = reencryptSecret(row.encrypted_secret, oldKeys);
        if (row.previous_encrypted_secret) {
          previous = reencryptSecret(row.previous_encrypted_secret, oldKeys);
        }
      } catch (err) {
        throw new Error(`Endpoint ${row.id}: ${(err as Error).message}`);
      }
      if (!secret && !previous) continue;
      await client.query(
        `UPDATE endpoints
         SET encrypted_secret = COALESCE($1, encrypted_secret),
             previous_encrypted_secret = COALESCE($2, previous_encrypted_secret)
         WHERE id = $3`,
        [secret, previous, row.id],
      );
      updated += 1;
    }
    await client.query("COMMIT");
    return { total: rows.length, updated };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}
