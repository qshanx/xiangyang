CREATE TABLE "class_teaching_review_ranges" (
  "id" SERIAL NOT NULL,
  "class_id" INTEGER NOT NULL,
  "local_start" VARCHAR(10) NOT NULL,
  "local_end" VARCHAR(10) NOT NULL,
  "timezone" VARCHAR(100) NOT NULL,
  "latest_review_id" INTEGER,
  "latest_revision" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "class_teaching_review_ranges_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "class_teaching_review_ranges_class_id_local_start_local_end_timezone_key" ON "class_teaching_review_ranges"("class_id", "local_start", "local_end", "timezone");

CREATE TABLE "class_teaching_reviews" (
  "id" SERIAL NOT NULL,
  "review_ref" VARCHAR(100) NOT NULL,
  "range_id" INTEGER NOT NULL,
  "revision" INTEGER NOT NULL,
  "revision_of_id" INTEGER,
  "input_set_hash" CHAR(64) NOT NULL,
  "roster_revision" CHAR(64) NOT NULL,
  "payload" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "class_teaching_reviews_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "class_teaching_reviews_review_ref_key" ON "class_teaching_reviews"("review_ref");
CREATE UNIQUE INDEX "class_teaching_reviews_range_id_revision_key" ON "class_teaching_reviews"("range_id", "revision");
CREATE UNIQUE INDEX "class_teaching_reviews_range_id_input_set_hash_key" ON "class_teaching_reviews"("range_id", "input_set_hash");
ALTER TABLE "class_teaching_review_ranges" ADD CONSTRAINT "class_teaching_review_ranges_latest_review_id_fkey" FOREIGN KEY ("latest_review_id") REFERENCES "class_teaching_reviews"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_teaching_reviews" ADD CONSTRAINT "class_teaching_reviews_range_id_fkey" FOREIGN KEY ("range_id") REFERENCES "class_teaching_review_ranges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_teaching_reviews" ADD CONSTRAINT "class_teaching_reviews_revision_of_id_fkey" FOREIGN KEY ("revision_of_id") REFERENCES "class_teaching_reviews"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "class_teaching_review_jobs" (
  "id" SERIAL NOT NULL,
  "job_ref" VARCHAR(100) NOT NULL,
  "teacher_id" INTEGER NOT NULL,
  "class_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(200) NOT NULL,
  "request_fingerprint" CHAR(64) NOT NULL,
  "roster_payload" JSONB NOT NULL,
  "local_start" VARCHAR(10) NOT NULL,
  "local_end" VARCHAR(10) NOT NULL,
  "timezone" VARCHAR(100) NOT NULL,
  "timezone_source" VARCHAR(30) NOT NULL,
  "calendar_policy_version" INTEGER NOT NULL,
  "authorization_context" JSONB NOT NULL,
  "occurred_from" TIMESTAMP(3) NOT NULL,
  "occurred_before" TIMESTAMP(3) NOT NULL,
  "input_checkpoint" JSONB,
  "status" VARCHAR(20) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "review_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "class_teaching_review_jobs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "class_teaching_review_jobs_job_ref_key" ON "class_teaching_review_jobs"("job_ref");
CREATE UNIQUE INDEX "class_teaching_review_jobs_teacher_id_idempotency_key_key" ON "class_teaching_review_jobs"("teacher_id", "idempotency_key");
CREATE INDEX "class_teaching_review_jobs_status_id_idx" ON "class_teaching_review_jobs"("status", "id");
ALTER TABLE "class_teaching_review_jobs" ADD CONSTRAINT "class_teaching_review_jobs_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "class_teaching_reviews"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_teaching_review_jobs" ADD CONSTRAINT "class_teaching_review_jobs_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_teaching_review_jobs" ADD CONSTRAINT "class_teaching_review_jobs_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_teaching_review_ranges" ADD CONSTRAINT "class_teaching_review_ranges_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_teaching_review_ranges" ADD CONSTRAINT "class_teaching_review_ranges_dates_ck" CHECK ("local_start" <= "local_end" AND "latest_revision" >= 0);
ALTER TABLE "class_teaching_reviews" ADD CONSTRAINT "class_teaching_reviews_revision_ck" CHECK ("revision" > 0);
ALTER TABLE "class_teaching_review_jobs" ADD CONSTRAINT "class_teaching_review_jobs_state_ck" CHECK ("status" IN ('pending', 'processing', 'completed', 'failed') AND "attempts" >= 0 AND "occurred_from" < "occurred_before");
