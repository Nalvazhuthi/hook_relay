-- Deleted endpoints stay as long as any event still shows a delivery to them.
ALTER TABLE "endpoints" ADD COLUMN "deleted_at" TIMESTAMPTZ(3);

-- Suspended users can't sign in, send events or have events delivered.
ALTER TABLE "users" ADD COLUMN "suspended_at" TIMESTAMPTZ(3);
