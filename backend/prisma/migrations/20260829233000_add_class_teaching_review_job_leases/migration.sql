ALTER TABLE "class_teaching_review_jobs"
  ADD COLUMN "lease_owner" VARCHAR(100),
  ADD COLUMN "lease_expires_at" TIMESTAMP(3),
  ADD COLUMN "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "class_teaching_review_jobs_status_next_attempt_at_id_idx" ON "class_teaching_review_jobs"("status", "next_attempt_at", "id");
ALTER TABLE "class_teaching_review_jobs" ADD CONSTRAINT "class_teaching_review_jobs_lease_ck" CHECK (("status" <> 'processing' OR ("lease_owner" IS NOT NULL AND "lease_expires_at" IS NOT NULL)) AND ("status" = 'processing' OR ("lease_owner" IS NULL AND "lease_expires_at" IS NULL)));
