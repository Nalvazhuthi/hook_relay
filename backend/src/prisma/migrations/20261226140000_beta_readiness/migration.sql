-- Accounts: email verification, and a version that ends old sessions after a password reset
ALTER TABLE "users"
  ADD COLUMN "email_verified_at" TIMESTAMP(3),
  ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "user_tokens" (
  "id" TEXT NOT NULL,
  "user_id" INTEGER NOT NULL,
  "purpose" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "user_tokens_token_hash_key" ON "user_tokens"("token_hash");
CREATE INDEX "user_tokens_user_id_idx" ON "user_tokens"("user_id");
ALTER TABLE "user_tokens" ADD CONSTRAINT "user_tokens_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rate limits shared by every API server
CREATE TABLE "rate_limits" (
  "key" TEXT NOT NULL,
  "tokens" DOUBLE PRECISION NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "rate_limits_updated_at_idx" ON "rate_limits"("updated_at");

-- Customer grouping and failure alerts
ALTER TABLE "endpoints"
  ADD COLUMN "customer_id" TEXT,
  ADD COLUMN "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "failing_since" TIMESTAMPTZ(3),
  ADD COLUMN "failure_alerted_at" TIMESTAMPTZ(3),
  ADD COLUMN "pending_alert" TEXT;
CREATE INDEX "endpoints_project_id_customer_id_idx" ON "endpoints"("project_id", "customer_id");

ALTER TABLE "events" ADD COLUMN "customer_id" TEXT;

-- Needed to delete old events quickly
CREATE INDEX "events_created_at_idx" ON "events"("created_at");
CREATE INDEX "deliveries_event_id_idx" ON "deliveries"("event_id");

-- Test inboxes: delete them with their workspace, and stop keeping a plain-text copy of
-- the signing secret. The endpoint already stores it encrypted.
ALTER TABLE "test_inboxes" DROP COLUMN "signing_secret";
-- NOT VALID enforces the links from now on without failing on rows left by workspaces
-- that were deleted earlier. The worker removes those once they expire.
ALTER TABLE "test_inboxes" ADD CONSTRAINT "test_inboxes_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE NOT VALID;
CREATE INDEX "test_inboxes_endpoint_id_idx" ON "test_inboxes"("endpoint_id");
ALTER TABLE "test_inboxes" ADD CONSTRAINT "test_inboxes_endpoint_id_fkey"
  FOREIGN KEY ("endpoint_id") REFERENCES "endpoints"("id") ON DELETE CASCADE ON UPDATE CASCADE NOT VALID;
