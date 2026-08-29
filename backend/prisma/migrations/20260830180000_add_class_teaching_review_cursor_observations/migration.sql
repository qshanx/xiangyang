-- Keep legacy cursors readable without inventing historical eligibility observations.
ALTER TABLE "class_teaching_review_automation_cursors"
  ADD COLUMN "first_observed_eligible_at" TIMESTAMP(3),
  ADD COLUMN "last_eligibility_observed_at" TIMESTAMP(3),
  ADD COLUMN "paused_at" TIMESTAMP(3),
  ADD COLUMN "resumed_observed_at" TIMESTAMP(3);

UPDATE "class_teaching_review_automation_cursors"
SET "first_observed_eligible_at" = "created_at",
    "last_eligibility_observed_at" = "created_at"
WHERE "first_observed_eligible_at" IS NULL
   OR "last_eligibility_observed_at" IS NULL;

ALTER TABLE "class_teaching_review_automation_cursors"
  ALTER COLUMN "first_observed_eligible_at" SET NOT NULL,
  ALTER COLUMN "last_eligibility_observed_at" SET NOT NULL,
  ADD CONSTRAINT "class_teaching_review_automation_cursors_observation_order_check"
    CHECK ("last_eligibility_observed_at" >= "first_observed_eligible_at");
