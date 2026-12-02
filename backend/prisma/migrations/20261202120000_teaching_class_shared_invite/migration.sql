ALTER TABLE "public"."classes"
  ADD COLUMN "teaching_invite_code" VARCHAR(20),
  ADD COLUMN "teaching_invite_paused" BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE "public"."classes"
SET "teaching_invite_code" = UPPER(LEFT(REPLACE(gen_random_uuid()::text, '-', ''), 10)
  || LEFT(REPLACE(gen_random_uuid()::text, '-', ''), 10))
WHERE "teaching_owner_id" IS NOT NULL;

CREATE UNIQUE INDEX "classes_teaching_invite_code_key" ON "public"."classes"("teaching_invite_code");
