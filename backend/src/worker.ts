import pool from "./config/db.ts";
import { assertRequiredConfig, RETENTION_DAYS } from "./config/env.ts";
import {
  claimNextDelivery,
  readPositiveInt,
  startDispatcher,
  type DeliveryJob,
} from "./queue.ts";
import { sendPendingAlerts } from "./services/alerts.ts";
import { processDelivery } from "./services/delivery.ts";
import { sendEmail } from "./services/mailer.ts";
import { removeExpiredData } from "./services/retention.ts";

assertRequiredConfig();

const POLL_INTERVAL_MS = 1_000;
const ALERT_INTERVAL_MS = 30_000;
const CLEANUP_INTERVAL_MS = 60 * 60_000;
// Keep the total well above the per-endpoint cap: that gap is what stops slow
// endpoints from using every slot.
const WORKER_CONCURRENCY = readPositiveInt("WORKER_CONCURRENCY", 50);
const ENDPOINT_CONCURRENCY = readPositiveInt("ENDPOINT_CONCURRENCY", 5);

/** Runs a task now and then on an interval, never overlapping itself. */
function repeat(name: string, intervalMs: number, task: () => Promise<void>) {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let running = Promise.resolve();
  const run = () => {
    running = task()
      .catch((err) => console.error(`${name} failed:`, err))
      .then(() => {
        if (!stopped) timer = setTimeout(run, intervalMs);
      });
  };
  run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    return running;
  };
}

console.log(
  `HookRelay worker started (up to ${WORKER_CONCURRENCY} deliveries at once, ${ENDPOINT_CONCURRENCY} per endpoint, events kept ${RETENTION_DAYS} days)`,
);

const dispatcher = startDispatcher<DeliveryJob>({
  concurrency: WORKER_CONCURRENCY,
  pollIntervalMs: POLL_INTERVAL_MS,
  claim: () => claimNextDelivery(pool, ENDPOINT_CONCURRENCY),
  process: (job) => processDelivery(pool, job),
  onError: (err) => console.error("Worker error:", err),
});

const stopAlerts = repeat("Failure alerts", ALERT_INTERVAL_MS, async () => {
  await sendPendingAlerts(pool, sendEmail);
});

const stopCleanup = repeat("Data cleanup", CLEANUP_INTERVAL_MS, async () => {
  const { events, inboxes } = await removeExpiredData(pool, RETENTION_DAYS);
  if (events + inboxes > 0) {
    console.log(`Removed ${events} old event(s) and ${inboxes} expired test inbox(es)`);
  }
});

let shuttingDown = false;

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("Shutting down worker gracefully...");
  await Promise.all([dispatcher.stop(), stopAlerts(), stopCleanup()]);
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
