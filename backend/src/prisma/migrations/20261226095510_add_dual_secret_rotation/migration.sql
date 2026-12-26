-- AlterTable
ALTER TABLE "endpoints" ADD COLUMN     "previous_encrypted_secret" TEXT,
ADD COLUMN     "previous_secret_expires_at" TIMESTAMP(3);
