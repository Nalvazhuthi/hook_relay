-- CreateTable
CREATE TABLE "test_inboxes" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "endpoint_id" TEXT NOT NULL,
    "signing_secret" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_inboxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_inbox_requests" (
    "id" TEXT NOT NULL,
    "inbox_id" TEXT NOT NULL,
    "headers" JSONB NOT NULL,
    "payload" JSONB NOT NULL,
    "signature" TEXT,
    "signature_valid" BOOLEAN NOT NULL DEFAULT false,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_inbox_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "test_inboxes_project_id_idx" ON "test_inboxes"("project_id");

-- CreateIndex
CREATE INDEX "test_inboxes_expires_at_idx" ON "test_inboxes"("expires_at");

-- CreateIndex
CREATE INDEX "test_inbox_requests_inbox_id_received_at_idx" ON "test_inbox_requests"("inbox_id", "received_at");

-- AddForeignKey
ALTER TABLE "test_inbox_requests" ADD CONSTRAINT "test_inbox_requests_inbox_id_fkey" FOREIGN KEY ("inbox_id") REFERENCES "test_inboxes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
