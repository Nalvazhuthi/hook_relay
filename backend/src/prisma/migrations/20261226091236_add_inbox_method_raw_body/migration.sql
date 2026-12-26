-- AlterTable
ALTER TABLE "test_inbox_requests" ADD COLUMN     "method" TEXT NOT NULL DEFAULT 'POST',
ADD COLUMN     "raw_body" TEXT NOT NULL DEFAULT '';
