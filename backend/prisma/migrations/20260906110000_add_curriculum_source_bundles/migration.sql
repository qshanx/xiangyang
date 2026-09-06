-- Purchased curriculum packages are immutable source archives, distinct from
-- documents that have passed parsing and RAG publication.
CREATE TABLE "curriculum_source_bundles" (
  "id" SERIAL NOT NULL,
  "bundle_ref" VARCHAR(120) NOT NULL,
  "knowledge_base_id" INTEGER NOT NULL,
  "archive_file_name" VARCHAR(500) NOT NULL,
  "archive_path" VARCHAR(1000) NOT NULL,
  "archive_sha256" CHAR(64) NOT NULL,
  "content_fingerprint" CHAR(64) NOT NULL,
  "file_count" INTEGER NOT NULL,
  "total_size_bytes" BIGINT NOT NULL,
  "manifest" JSONB NOT NULL,
  "created_by_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "curriculum_source_bundles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "curriculum_source_bundles_file_count_ck" CHECK ("file_count" > 0),
  CONSTRAINT "curriculum_source_bundles_total_size_ck" CHECK ("total_size_bytes" > 0)
);

CREATE UNIQUE INDEX "curriculum_source_bundles_bundle_ref_key"
  ON "curriculum_source_bundles"("bundle_ref");
CREATE UNIQUE INDEX "curriculum_source_bundles_knowledge_base_id_content_fingerprint_key"
  ON "curriculum_source_bundles"("knowledge_base_id", "content_fingerprint");
CREATE INDEX "curriculum_source_bundles_knowledge_base_id_created_at_idx"
  ON "curriculum_source_bundles"("knowledge_base_id", "created_at");

ALTER TABLE "curriculum_source_bundles"
  ADD CONSTRAINT "curriculum_source_bundles_knowledge_base_id_fkey"
    FOREIGN KEY ("knowledge_base_id") REFERENCES "knowledge_bases"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "curriculum_source_bundles_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
