-- Expand only. The compatibility Evidence writer is deployed before the
-- contract migration, so old binaries can still operate while sequence is NULL.
CREATE TABLE "learning_evidence_streams" (
    "learner_id" INTEGER NOT NULL,
    "next_sequence" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "learning_evidence_streams_pkey" PRIMARY KEY ("learner_id")
);

ALTER TABLE "learning_evidence_records" ADD COLUMN "stream_sequence" INTEGER;
CREATE INDEX "learning_evidence_records_learner_id_stream_sequence_idx"
ON "learning_evidence_records"("learner_id", "stream_sequence");

CREATE TABLE "periodic_learning_summary_ranges" (
    "id" SERIAL NOT NULL,
    "learner_id" INTEGER NOT NULL,
    "type" VARCHAR(30) NOT NULL,
    "local_start" VARCHAR(10) NOT NULL,
    "local_end" VARCHAR(10) NOT NULL,
    "timezone" VARCHAR(100) NOT NULL,
    "latest_summary_id" INTEGER,
    "latest_source_version" VARCHAR(500),
    "latest_revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "periodic_learning_summary_ranges_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "periodic_learning_summary_ranges_learner_id_type_local_start_local_end_timezone_key"
ON "periodic_learning_summary_ranges"("learner_id", "type", "local_start", "local_end", "timezone");

CREATE TABLE "periodic_learning_summaries" (
    "id" SERIAL NOT NULL,
    "summary_ref" VARCHAR(100) NOT NULL,
    "learner_id" INTEGER NOT NULL,
    "range_id" INTEGER NOT NULL,
    "type" VARCHAR(30) NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "local_start" VARCHAR(10) NOT NULL,
    "local_end" VARCHAR(10) NOT NULL,
    "timezone" VARCHAR(100) NOT NULL,
    "source_version" VARCHAR(500) NOT NULL,
    "evidence_set_hash" CHAR(64) NOT NULL,
    "generated_at" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "revision" INTEGER NOT NULL,
    "revision_of_id" INTEGER,
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "content_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "periodic_learning_summaries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "periodic_learning_summaries_summary_ref_key" ON "periodic_learning_summaries"("summary_ref");
CREATE UNIQUE INDEX "periodic_learning_summaries_range_id_revision_key" ON "periodic_learning_summaries"("range_id", "revision");
CREATE UNIQUE INDEX "periodic_learning_summaries_learner_id_type_local_start_local_end_timezone_evidence_set_hash_key"
ON "periodic_learning_summaries"("learner_id", "type", "local_start", "local_end", "timezone", "evidence_set_hash");
CREATE INDEX "periodic_learning_summaries_learner_id_generated_at_idx" ON "periodic_learning_summaries"("learner_id", "generated_at");

CREATE TABLE "periodic_learning_role_snapshots" (
    "id" SERIAL NOT NULL,
    "summary_id" INTEGER NOT NULL,
    "audience" VARCHAR(20) NOT NULL,
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(30) NOT NULL,
    "payload" JSONB NOT NULL,
    "content_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "periodic_learning_role_snapshots_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "periodic_learning_role_snapshots_summary_id_audience_key"
ON "periodic_learning_role_snapshots"("summary_id", "audience");

CREATE TABLE "periodic_learning_summary_jobs" (
    "id" SERIAL NOT NULL,
    "job_ref" VARCHAR(100) NOT NULL,
    "learner_id" INTEGER NOT NULL,
    "idempotency_key" VARCHAR(200) NOT NULL,
    "request_fingerprint" CHAR(64) NOT NULL,
    "type" VARCHAR(30) NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "local_start" VARCHAR(10) NOT NULL,
    "local_end" VARCHAR(10) NOT NULL,
    "local_day_count" INTEGER NOT NULL,
    "timezone" VARCHAR(100) NOT NULL,
    "correlation_id" VARCHAR(100) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "source_version" VARCHAR(500),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_until" TIMESTAMP(3),
    "last_error" VARCHAR(200),
    "summary_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "periodic_learning_summary_jobs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "periodic_learning_summary_jobs_job_ref_key" ON "periodic_learning_summary_jobs"("job_ref");
CREATE UNIQUE INDEX "periodic_learning_summary_jobs_learner_id_idempotency_key_key"
ON "periodic_learning_summary_jobs"("learner_id", "idempotency_key");
CREATE INDEX "periodic_learning_summary_jobs_status_available_at_id_idx"
ON "periodic_learning_summary_jobs"("status", "available_at", "id");
CREATE INDEX "periodic_learning_summary_jobs_learner_id_local_start_local_end_timezone_idx"
ON "periodic_learning_summary_jobs"("learner_id", "local_start", "local_end", "timezone");

ALTER TABLE "learning_evidence_streams" ADD CONSTRAINT "learning_evidence_streams_learner_id_fkey"
FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "periodic_learning_summary_ranges" ADD CONSTRAINT "periodic_learning_summary_ranges_learner_id_fkey"
FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "periodic_learning_summaries" ADD CONSTRAINT "periodic_learning_summaries_learner_id_fkey"
FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "periodic_learning_summaries" ADD CONSTRAINT "periodic_learning_summaries_range_id_fkey"
FOREIGN KEY ("range_id") REFERENCES "periodic_learning_summary_ranges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "periodic_learning_summary_ranges" ADD CONSTRAINT "periodic_learning_summary_ranges_latest_summary_id_fkey"
FOREIGN KEY ("latest_summary_id") REFERENCES "periodic_learning_summaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "periodic_learning_summaries" ADD CONSTRAINT "periodic_learning_summaries_revision_of_id_fkey"
FOREIGN KEY ("revision_of_id") REFERENCES "periodic_learning_summaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "periodic_learning_role_snapshots" ADD CONSTRAINT "periodic_learning_role_snapshots_summary_id_fkey"
FOREIGN KEY ("summary_id") REFERENCES "periodic_learning_summaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "periodic_learning_summary_jobs" ADD CONSTRAINT "periodic_learning_summary_jobs_learner_id_fkey"
FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "periodic_learning_summary_jobs" ADD CONSTRAINT "periodic_learning_summary_jobs_summary_id_fkey"
FOREIGN KEY ("summary_id") REFERENCES "periodic_learning_summaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
