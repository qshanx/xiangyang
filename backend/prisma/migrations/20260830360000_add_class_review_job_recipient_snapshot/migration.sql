ALTER TABLE "class_teaching_review_jobs"
  ADD COLUMN "recipient_teacher_refs" JSONB;

ALTER TABLE "class_teaching_review_jobs"
  ADD COLUMN "period_type" VARCHAR(10);
