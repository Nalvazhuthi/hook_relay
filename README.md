# HookRelay

Reliable webhook delivery infrastructure built with **Next.js**, **Express**, **PostgreSQL**, and **Prisma**.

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
2. The API validates the payload (256 KB limit) and inserts the `event` and one `delivery` per active subscribed `endpoint` in a single PostgreSQL transaction, returning `202 Accepted`.
3. The worker claims due `deliveries` with `FOR UPDATE SKIP LOCKED`, sets a 30s lease, and commits before making the HTTP call.
4. It verifies the target URL (HTTPS only, DNS-pinned to block private/loopback/metadata IPs and DNS rebinding), signs `${event_id}.${timestamp}.${rawBody}` with HMAC-SHA256, and sends with a 15s timeout.
5. On failure, it retries with exponential backoff + jitter (`30s`, `2m`, `10m`, `1h`, `6h`, `24h`) before moving exhausted deliveries to the Dead Letter Queue (`status = 'dead'`) for manual replay.

## Local Setup

### Option 1: Docker Compose
```bash
docker compose up -d
```

### Option 2: Manual
1. **Backend (`backend/`):**
   ```bash
   npm install
   npx prisma migrate dev --name init
   npm run dev     # API on :4000
   npm run worker  # Delivery worker
   ```
2. **Frontend (`frontend/`):**
   ```bash
   npm install
   npm run dev     # Dashboard on :3000
   ```

## Failure & Integration Tests

Run against a real PostgreSQL instance:
```bash
cd backend
node --test --env-file=.env ./src/tests/failure.test.ts
```

Covers:
- **Worker crash recovery:** Expired `processing` leases (`lease_until < NOW()`) are reclaimed.
- **Concurrent workers:** Two workers using `FOR UPDATE SKIP LOCKED` never double-claim the same job.
- **SSRF protection:** Blocks IPv4/IPv6 private, loopback, and metadata IPs, and pins the resolved IP on connect.
