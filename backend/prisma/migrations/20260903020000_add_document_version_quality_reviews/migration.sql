CREATE TABLE "document_version_quality_reviews" (
  "id" SERIAL NOT NULL,
  "document_version_id" INTEGER NOT NULL,
  "model_alias" VARCHAR(100) NOT NULL,
  "policy_version" VARCHAR(80) NOT NULL,
  "status" VARCHAR(20) NOT NULL,
  "sample_refs" JSONB NOT NULL,
  "result" JSONB NOT NULL,
  "failure_code" VARCHAR(100),
  "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_version_quality_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "document_version_quality_reviews_document_version_id_key"
  ON "document_version_quality_reviews"("document_version_id");
CREATE INDEX "document_version_quality_reviews_status_reviewed_at_idx"
  ON "document_version_quality_reviews"("status", "reviewed_at");

ALTER TABLE "document_version_quality_reviews"
  ADD CONSTRAINT "document_version_quality_reviews_document_version_id_fkey"
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
