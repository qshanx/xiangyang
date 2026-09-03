CREATE TABLE "knowledge_document_processing_jobs" (
  "id" SERIAL NOT NULL,
  "job_ref" VARCHAR(120) NOT NULL,
  "request_key" CHAR(64) NOT NULL,
  "document_id" INTEGER NOT NULL,
  "requested_by_id" INTEGER NOT NULL,
  "strategy" VARCHAR(20) NOT NULL,
  "source_hash" CHAR(64) NOT NULL,
  "source_run_key" CHAR(64),
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "stage" VARCHAR(30) NOT NULL DEFAULT 'queued',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lease_owner" VARCHAR(120),
  "lease_expires_at" TIMESTAMP(3),
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "failure_code" VARCHAR(80),
  "result" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "completed_at" TIMESTAMP(3),
  CONSTRAINT "knowledge_document_processing_jobs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "knowledge_document_processing_jobs_job_ref_key" ON "knowledge_document_processing_jobs"("job_ref");
CREATE UNIQUE INDEX "knowledge_document_processing_jobs_request_key_key" ON "knowledge_document_processing_jobs"("request_key");
CREATE UNIQUE INDEX "knowledge_document_processing_jobs_source_run_key_key" ON "knowledge_document_processing_jobs"("source_run_key");
CREATE INDEX "knowledge_document_processing_jobs_document_id_created_at_idx" ON "knowledge_document_processing_jobs"("document_id", "created_at");
CREATE INDEX "knowledge_document_processing_jobs_status_next_attempt_at_id_idx" ON "knowledge_document_processing_jobs"("status", "next_attempt_at", "id");

ALTER TABLE "knowledge_document_processing_jobs" ADD CONSTRAINT "knowledge_document_processing_jobs_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "knowledge_document_processing_jobs" ADD CONSTRAINT "knowledge_document_processing_jobs_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
