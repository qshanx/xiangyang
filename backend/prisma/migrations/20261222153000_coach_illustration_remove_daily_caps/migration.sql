-- Preserve historical slot numbers and their constraints. New replies use only
-- the reference primary key for deduplication and leave both slots NULL.
ALTER TABLE "public"."coach_illustration_requests"
    ALTER COLUMN "site_slot" DROP NOT NULL,
    ALTER COLUMN "user_slot" DROP NOT NULL;
