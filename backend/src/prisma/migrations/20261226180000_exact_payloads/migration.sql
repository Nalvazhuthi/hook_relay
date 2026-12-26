-- json keeps the text exactly as it was received. jsonb changes key order and formatting.
ALTER TABLE "events" ALTER COLUMN "payload" TYPE JSON USING "payload"::json;

-- Disabled endpoints now collect events until they are enabled again. Test inboxes that
-- are already gone will never be enabled, so they must not collect any.
DELETE FROM "subscriptions" s
USING "endpoints" e
WHERE e."id" = s."endpoint_id"
  AND e."status" = 'disabled'
  AND e."url" LIKE '%/inbox/inb\_%'
  AND NOT EXISTS (SELECT 1 FROM "test_inboxes" ti WHERE ti."endpoint_id" = e."id");
