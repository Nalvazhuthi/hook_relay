import pg from "pg";
import { assertRequiredConfig } from "../config/env.ts";
import { reencryptAllSecrets } from "../services/reencryptSecrets.ts";

assertRequiredConfig();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const oldKeys = [process.env.PREVIOUS_ENCRYPTION_KEY, process.env.JWT_SECRET].filter(
    (key): key is string => Boolean(key),
  );
  const { total, updated } = await reencryptAllSecrets(client, oldKeys);
  console.log(`Signing secrets: ${updated} of ${total} moved to ENCRYPTION_KEY`);
} finally {
  await client.end();
}
