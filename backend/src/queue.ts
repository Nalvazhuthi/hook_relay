import type { Pool } from "pg";

export const LEASE_SECONDS = 30;

// Any fixed number works; it only has to be the same in every worker.
const CLAIM_LOCK_ID = 7_265_001;

export type DeliveryJob = {
  id: string;
  event_id: string;
  endpoint_id: string;
  attempt_count: number;
  event_type: string;
  /** JSON text, exactly as it was received. */
  payload: string;
  url: string;
  encrypted_secret: string;
  previous_encrypted_secret: string | null;
  previous_secret_expires_at: string | null;
};

/**
 * Claims the oldest due delivery whose endpoint is below its concurrency cap.
 * An endpoint's own concurrency_limit overrides the default cap.
 */
export async function claimNextDelivery(
  pool: Pool,
  defaultEndpointLimit: number,
): Promise<DeliveryJob | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Claims run one at a time across all workers. Without this, two workers could
    // both count the same free slot and exceed the cap. It is held only while claiming.
    await client.query("SELECT pg_advisory_xact_lock($1)", [CLAIM_LOCK_ID]);

    // Expired leases don't count as busy; otherwise a crashed worker's jobs
    // would fill the cap and could never be reclaimed.
    const claimResult = await client.query<DeliveryJob>(
      `WITH busy AS (
         SELECT endpoint_id, COUNT(*) AS in_flight
         FROM deliveries
         WHERE status = 'processing' AND lease_until >= NOW()
         GROUP BY endpoint_id
       )
       SELECT d.id, d.event_id, d.endpoint_id, d.attempt_count,
              e.type AS event_type, e.payload::text AS payload,
              ep.url, ep.encrypted_secret, ep.previous_encrypted_secret, ep.previous_secret_expires_at
       FROM deliveries d
       INNER JOIN events e ON e.id = d.event_id
       INNER JOIN endpoints ep ON ep.id = d.endpoint_id
       LEFT JOIN busy ON busy.endpoint_id = d.endpoint_id
       WHERE ep.status = 'active'
         AND (
           (d.status = 'pending' AND d.next_attempt_at <= NOW())
           OR (d.status = 'processing' AND d.lease_until < NOW())
         )
         AND NOT EXISTS (
           SELECT 1 FROM projects p
           INNER JOIN users u ON u.id = p.user_id
           WHERE p.id = ep.project_id AND u.suspended_at IS NOT NULL
         )
         AND COALESCE(busy.in_flight, 0) < COALESCE(ep.concurrency_limit, $1)
       ORDER BY d.next_attempt_at ASC
       LIMIT 1
       FOR UPDATE OF d SKIP LOCKED`,
      [defaultEndpointLimit],
    );

    const job = claimResult.rows[0] ?? null;
    if (job) {
      await client.query(
        `UPDATE deliveries
         SET status = 'processing',
             lease_until = NOW() + ($1 || ' seconds')::interval,
             updated_at = NOW()
         WHERE id = $2`,
        [LEASE_SECONDS, job.id],
      );
    }

    await client.query("COMMIT");
    return job;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

type DispatcherOptions<Job> = {
  concurrency: number;
  pollIntervalMs: number;
  claim: () => Promise<Job | null>;
  process: (job: Job) => Promise<void>;
  onError: (err: unknown) => void;
};

/** Runs up to `concurrency` jobs at once. stop() resolves once running jobs finish. */
export function startDispatcher<Job>(options: DispatcherOptions<Job>) {
  const { concurrency, pollIntervalMs, claim, process, onError } = options;
  const active = new Set<Promise<void>>();
  let stopping = false;
  let wake = () => {};

  // Ends early when a job finishes, because that may free a slot for its endpoint.
  const waitForWork = (timeoutMs?: number) =>
    new Promise<void>((resolve) => {
      const timer =
        timeoutMs === undefined ? undefined : setTimeout(resolve, timeoutMs);
      wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });

  const run = async () => {
    let finished = 0;
    while (!stopping) {
      if (active.size >= concurrency) {
        await waitForWork();
        continue;
      }

      const finishedBefore = finished;
      let job: Job | null = null;
      try {
        job = await claim();
      } catch (err) {
        onError(err);
        if (!stopping) await waitForWork(pollIntervalMs);
        continue;
      }

      if (job === null) {
        // Skip the wait if a job finished during the claim: its slot is free now.
        if (!stopping && finished === finishedBefore) {
          await waitForWork(pollIntervalMs);
        }
        continue;
      }

      const task: Promise<void> = process(job)
        .catch(onError)
        .finally(() => {
          active.delete(task);
          finished += 1;
          wake();
        });
      active.add(task);
    }
    await Promise.all(active);
  };

  const done = run();
  return {
    stop: () => {
      stopping = true;
      wake();
      return done;
    },
  };
}

export function readPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a whole number of 1 or more`);
  }
  return value;
}
