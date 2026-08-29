-- #113 foundation: a class review may be requested by a teacher or the
-- PeriodicSummary automation owner.  Existing teacher receipts remain valid.
ALTER TABLE "class_teaching_review_jobs"
  ADD COLUMN "requested_by_kind" VARCHAR(20) NOT NULL DEFAULT 'teacher',
  ADD COLUMN "system_business_key" VARCHAR(240),
  ALTER COLUMN "teacher_id" DROP NOT NULL,
  ADD CONSTRAINT "class_teaching_review_jobs_requester_check"
    CHECK (
      ("requested_by_kind" = 'teacher' AND "teacher_id" IS NOT NULL AND "system_business_key" IS NULL)
      OR
      ("requested_by_kind" = 'system' AND "teacher_id" IS NULL AND "system_business_key" IS NOT NULL)
    );

CREATE UNIQUE INDEX "class_teaching_review_jobs_system_business_key_key"
  ON "class_teaching_review_jobs"("system_business_key");

CREATE TABLE "class_teaching_review_automation_cursors" (
  "id" SERIAL NOT NULL,
  "class_id" INTEGER NOT NULL,
  "period_type" VARCHAR(10) NOT NULL,
  "timezone" VARCHAR(100) NOT NULL,
  "cursor_after" TIMESTAMP(3) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'active',
  "lease_until" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "class_teaching_review_automation_cursors_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_teaching_review_automation_cursors_period_type_check" CHECK ("period_type" IN ('week', 'month')),
  CONSTRAINT "class_teaching_review_automation_cursors_status_check" CHECK ("status" IN ('active', 'paused')),
  CONSTRAINT "class_teaching_review_automation_cursors_attempts_check" CHECK ("attempts" >= 0)
);
CREATE UNIQUE INDEX "class_teaching_review_automation_cursors_class_id_period_type_timezone_key"
  ON "class_teaching_review_automation_cursors"("class_id", "period_type", "timezone");
CREATE INDEX "class_teaching_review_automation_cursors_status_lease_until_id_idx"
  ON "class_teaching_review_automation_cursors"("status", "lease_until", "id");

CREATE TABLE "class_teaching_review_refresh_intents" (
  "id" SERIAL NOT NULL,
  "range_id" INTEGER NOT NULL,
  "requested_generation" INTEGER NOT NULL DEFAULT 0,
  "applied_generation" INTEGER NOT NULL DEFAULT 0,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "lease_until" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "class_teaching_review_refresh_intents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_teaching_review_refresh_intents_range_id_key" UNIQUE ("range_id"),
  CONSTRAINT "class_teaching_review_refresh_intents_generation_check"
    CHECK ("requested_generation" >= "applied_generation" AND "applied_generation" >= 0),
  CONSTRAINT "class_teaching_review_refresh_intents_status_check" CHECK ("status" IN ('pending', 'processing')),
  CONSTRAINT "class_teaching_review_refresh_intents_attempts_check" CHECK ("attempts" >= 0),
  CONSTRAINT "class_teaching_review_refresh_intents_range_id_fkey"
    FOREIGN KEY ("range_id") REFERENCES "class_teaching_review_ranges"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "class_teaching_review_refresh_intents_status_lease_until_id_idx"
  ON "class_teaching_review_refresh_intents"("status", "lease_until", "id");
