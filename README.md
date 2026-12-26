# HookRelay

Reliable webhooks for small SaaS teams. Your app sends one request, and HookRelay signs it, delivers it to every subscribed endpoint, retries failures and emails you when an endpoint keeps failing.

Built with **Next.js**, **Express** and **PostgreSQL**, with **Prisma** for migrations. The complete developer guide is part of the dashboard, at `/docs`. In this repository, see the [quickstart](docs/quickstart.md) and the [OpenAPI file](docs/openapi.yaml).

## Architecture

```mermaid
flowchart LR
  App[Your App] -->|POST /v1/events + API Key| API[Express API]
  API -->|Single TX: event + deliveries| DB[(PostgreSQL)]
  Worker[Delivery Worker] -->|FOR UPDATE SKIP LOCKED| DB
  Worker -->|HTTPS + HMAC-SHA256| Receiver[Customer Endpoint]
  Dashboard[Next.js Dashboard] -->|JWT Auth| API
```

### How One Event Travels
1. Your app sends `POST /v1/events` with an API key and optional `idempotency-key`.
2. The API validates the payload (256 KB limit) and inserts the `event` and one `delivery` per subscribed `endpoint` (held while the endpoint is disabled) in a single PostgreSQL transaction, returning `202 Accepted`.
3. The worker claims due `deliveries` with `FOR UPDATE SKIP LOCKED`, sets a 30s lease, and commits before making the HTTP call.
4. It verifies the target URL (HTTPS only, DNS-pinned to block private/loopback/metadata IPs and DNS rebinding), signs `${event_id}.${timestamp}.${rawBody}` with HMAC-SHA256, in the [Standard Webhooks](https://www.standardwebhooks.com/) format, and allows 15s for the whole request.
5. On failure, it retries with exponential backoff + jitter (`30s`, `2m`, `10m`, `1h`, `6h`, `24h`) before moving exhausted deliveries to the Dead Letter Queue (`status = 'dead'`) for manual replay.

## Local Setup

You need Node.js 22.18 or later. First create the `.env` files, with random secrets:

```bash
node scripts/create-env.mjs
```

### Option 1: Docker Compose
```bash
docker compose up --build
```

This starts PostgreSQL, applies the migrations and runs the API, worker and dashboard. Open http://localhost:3000. If a port is already in use, change it in `.env`.

If you ran an older version with Docker, its database has a different password. Either set `POSTGRES_PASSWORD` in `.env` to the old one, or run `docker compose down -v` to **delete that database** and start fresh.

### Option 2: Manual
1. Set `DATABASE_URL` in `backend/.env` to an empty PostgreSQL database.
2. **Backend (`backend/`):**
   ```bash
   npm install
   npm run migrate # Applies migrations. Run it again after every update
   npm run dev     # API on :4000
   npm run worker  # Delivery worker, in a second terminal
   ```
3. **Frontend (`frontend/`):**
   ```bash
   npm install
   npm run dev     # Dashboard on :3000
   ```

### Email
Set `SMTP_URL` to send password resets, address confirmations and failure alerts. Without it, development prints them in the logs; with `NODE_ENV=production`, they are not sent and an error is logged.

### Admin
Sign up, then make that account an admin from `backend/`. Reload the dashboard to see the **Admin** link:

```bash
npm run make-admin -- you@example.com
```

In Docker, run `docker compose exec api npm run make-admin -- you@example.com`. Admins can choose other admins, suspend or delete users, and see delivery health.

### Secrets
`ENCRYPTION_KEY` encrypts signing secrets and must differ from `JWT_SECRET`. **Back it up:** without it, every endpoint needs a new signing secret. To change it, set `PREVIOUS_ENCRYPTION_KEY` to the old value, run `npm run migrate`, then remove it.

### Other settings (optional, in `backend/.env`)
- `WORKER_CONCURRENCY` (default `50`): deliveries one worker sends at once.
- `ENDPOINT_CONCURRENCY` (default `5`): deliveries sent at once to any single endpoint, across all workers. Keep it well below `WORKER_CONCURRENCY`, so slow endpoints cannot use every slot.
- `RETENTION_DAYS` (default `30`): how long events and their delivery history are kept.
- `EVENT_RATE_PER_SECOND` (default `50`) and `EVENT_RATE_BURST` (default `500`): the event limit for each workspace, shared by all API servers.
- `TRUST_PROXY_HOPS` (default `0`): the number of proxies in front of the API. Set this behind a load balancer, or sign-in limits will treat all visitors as one.

## Tests

```bash
cd backend
npm run typecheck
npm test
```

Each test file creates its own database with the real migrations and drops it afterwards, so your data is never touched. Tests use the server in `TEST_DATABASE_URL`, or in `DATABASE_URL` if that isn't set, and the user needs permission to create databases.

They run the real API and worker: HTTPS delivery and signatures, the retry schedule, timeouts, crash recovery, limits per endpoint, blocked private addresses, idempotency, alerts, bulk replay, account recovery and data cleanup. GitHub Actions runs them on every push, with type checks and a production build.
