-- #106 B1 expand only. It deliberately creates no generation, ready state or current pointer.
ALTER TABLE "knowledge_documents"
  ADD COLUMN "current_ready_version_id" INTEGER,
  ADD COLUMN "current_ready_version_document_id" INTEGER,
  ADD COLUMN "next_version_generation" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "knowledge_documents_ready_pointer_same_root_ck"
    CHECK (("current_ready_version_id" IS NULL) = ("current_ready_version_document_id" IS NULL)
      AND ("current_ready_version_document_id" IS NULL OR "current_ready_version_document_id" = "id"));

CREATE TABLE "knowledge_document_versions" (
  "id" SERIAL PRIMARY KEY,
  "version_ref" VARCHAR(120) NOT NULL UNIQUE,
  "document_id" INTEGER NOT NULL,
  "generation" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "canonical_input_fingerprint" VARCHAR(64) NOT NULL,
  "attempt_token_hash" VARCHAR(64) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "document_kind" VARCHAR(20) NOT NULL,
  "retrieval_mode" VARCHAR(20) NOT NULL,
  "retrieval_model_alias" VARCHAR(100),
  "retrieval_dimension" INTEGER,
  "version_policy_fingerprint" VARCHAR(64) NOT NULL,
  "status" VARCHAR(20) NOT NULL,
  "source_file_name_snapshot" VARCHAR(500) NOT NULL,
  "source_file_type" VARCHAR(120) NOT NULL,
  "source_file_size_bytes" INTEGER NOT NULL,
  "source_file_hash" VARCHAR(64) NOT NULL,
  "display_title_snapshot" VARCHAR(500),
  "parser_version" VARCHAR(100),
  "structure_content_hash" VARCHAR(64),
  "artifact_manifest" JSONB,
  "created_by_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ready_at" TIMESTAMP(3),
  "failure_code" VARCHAR(100),
  CONSTRAINT "knowledge_document_versions_document_generation_key" UNIQUE ("document_id", "generation"),
  CONSTRAINT "knowledge_document_versions_document_idempotency_key" UNIQUE ("document_id", "idempotency_key"),
  CONSTRAINT "knowledge_document_versions_document_id_id_key" UNIQUE ("document_id", "id"),
  CONSTRAINT "knowledge_document_versions_status_ck" CHECK ("status" IN ('building', 'ready', 'failed')),
  CONSTRAINT "knowledge_document_versions_kind_ck" CHECK ("document_kind" IN ('textbook', 'generic')),
  CONSTRAINT "knowledge_document_versions_retrieval_mode_ck" CHECK ("retrieval_mode" IN ('lexical', 'vector')),
  CONSTRAINT "knowledge_document_versions_state_ck" CHECK (
    ("status" = 'building' AND "ready_at" IS NULL AND "failure_code" IS NULL)
    OR ("status" = 'ready' AND "ready_at" IS NOT NULL AND "failure_code" IS NULL)
    OR ("status" = 'failed' AND "ready_at" IS NULL AND "failure_code" IS NOT NULL)),
  CONSTRAINT "knowledge_document_versions_vector_policy_ck" CHECK (
    ("retrieval_mode" = 'lexical' AND "retrieval_model_alias" IS NULL AND "retrieval_dimension" IS NULL)
    OR ("retrieval_mode" = 'vector' AND "retrieval_model_alias" IS NOT NULL AND "retrieval_dimension" > 0)),
  CONSTRAINT "knowledge_document_versions_document_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE RESTRICT,
  CONSTRAINT "knowledge_document_versions_creator_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE INDEX "knowledge_document_versions_document_status_idx" ON "knowledge_document_versions"("document_id", "status");
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_ready_pointer_fkey"
  FOREIGN KEY ("current_ready_version_document_id", "current_ready_version_id")
  REFERENCES "knowledge_document_versions"("document_id", "id") ON DELETE RESTRICT;

CREATE TABLE "document_version_sources" (
  "id" SERIAL PRIMARY KEY, "source_ref" VARCHAR(120) NOT NULL UNIQUE,
  "document_version_id" INTEGER NOT NULL UNIQUE, "storage_object_ref" VARCHAR(1000) NOT NULL,
  "file_name_snapshot" VARCHAR(500) NOT NULL, "media_type" VARCHAR(120) NOT NULL,
  "size_bytes" INTEGER NOT NULL, "sha256" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_version_sources_version_fkey" FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT
);
CREATE TABLE "document_version_contents" (
  "id" SERIAL PRIMARY KEY, "content_ref" VARCHAR(160) NOT NULL UNIQUE, "document_version_id" INTEGER NOT NULL,
  "content_type" VARCHAR(20) NOT NULL, "content" TEXT NOT NULL, "content_hash" VARCHAR(64) NOT NULL,
  "page_number" INTEGER, "sheet_name" VARCHAR(200), "row_index" INTEGER, "section_index" INTEGER,
  "title" VARCHAR(500), "char_count" INTEGER NOT NULL, "sort_order" INTEGER NOT NULL, "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("document_version_id", "sort_order"),
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT
);
CREATE TABLE "document_version_blocks" (
  "id" SERIAL PRIMARY KEY, "block_ref" VARCHAR(160) NOT NULL UNIQUE, "document_version_id" INTEGER NOT NULL,
  "block_index" INTEGER NOT NULL, "block_type" VARCHAR(30) NOT NULL, "content" TEXT NOT NULL,
  "normalized_content" TEXT NOT NULL, "content_hash" VARCHAR(64) NOT NULL, "is_preview_visible" BOOLEAN NOT NULL DEFAULT TRUE,
  "is_rag_eligible" BOOLEAN NOT NULL DEFAULT TRUE, "quality_level" VARCHAR(10) NOT NULL, "issue_reasons" JSONB,
  "stats" JSONB, "source" JSONB, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("document_version_id", "block_index"),
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT
);
CREATE TABLE "document_version_chunks" (
  "id" SERIAL PRIMARY KEY, "chunk_ref" VARCHAR(160) NOT NULL UNIQUE, "document_version_id" INTEGER NOT NULL,
  "chunk_index" INTEGER NOT NULL, "content" TEXT NOT NULL, "content_hash" VARCHAR(64) NOT NULL,
  "token_count" INTEGER NOT NULL, "block_id_range" JSONB, "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("document_version_id", "chunk_index"), UNIQUE ("document_version_id", "id"),
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT
);
CREATE TABLE "document_outline_versions" (
  "id" SERIAL PRIMARY KEY, "outline_ref" VARCHAR(180) NOT NULL UNIQUE, "document_version_id" INTEGER NOT NULL,
  "chapter_no" INTEGER NOT NULL, "chapter_label" VARCHAR(200) NOT NULL, "chapter_title" VARCHAR(200) NOT NULL,
  "chunk_start_index" INTEGER, "chunk_end_index" INTEGER, "page_start" INTEGER, "page_end" INTEGER,
  "sort_order" INTEGER NOT NULL, "source_text" TEXT, "confidence" VARCHAR(20) NOT NULL, "content_hash" VARCHAR(64) NOT NULL,
  UNIQUE ("document_version_id", "chapter_no"), UNIQUE ("document_version_id", "id"),
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT
);
CREATE TABLE "document_section_versions" (
  "id" SERIAL PRIMARY KEY, "section_ref" VARCHAR(220) NOT NULL UNIQUE, "document_version_id" INTEGER NOT NULL,
  "outline_version_id" INTEGER NOT NULL, "section_no" VARCHAR(20) NOT NULL, "section_title" VARCHAR(200) NOT NULL,
  "page_number" INTEGER, "sort_order" INTEGER NOT NULL, "content_hash" VARCHAR(64) NOT NULL,
  UNIQUE ("outline_version_id", "section_no"),
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT,
  FOREIGN KEY ("document_version_id", "outline_version_id") REFERENCES "document_outline_versions"("document_version_id", "id") ON DELETE RESTRICT
);
CREATE TABLE "document_embedding_generations" (
  "id" SERIAL PRIMARY KEY, "embedding_generation_ref" VARCHAR(180) NOT NULL UNIQUE, "document_version_id" INTEGER NOT NULL,
  "generation" INTEGER NOT NULL, "model_alias" VARCHAR(100) NOT NULL, "dimension" INTEGER NOT NULL,
  "input_content_hash" VARCHAR(64) NOT NULL, "idempotency_key" VARCHAR(160) NOT NULL, "canonical_input_fingerprint" VARCHAR(64) NOT NULL, "attempt_token_hash" VARCHAR(64) NOT NULL, "status" VARCHAR(20) NOT NULL, "state_version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "ready_at" TIMESTAMP(3),
  UNIQUE ("document_version_id", "generation"), UNIQUE ("document_version_id", "idempotency_key"), UNIQUE ("document_version_id", "id"),
  CHECK ("status" IN ('building', 'ready', 'failed')),
  CHECK (("status" = 'building' AND "ready_at" IS NULL) OR ("status" = 'ready' AND "ready_at" IS NOT NULL) OR ("status" = 'failed' AND "ready_at" IS NULL)),
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT
);
CREATE TABLE "document_embedding_vectors" (
  "id" SERIAL PRIMARY KEY, "document_version_id" INTEGER NOT NULL, "embedding_generation_id" INTEGER NOT NULL,
  "chunk_id" INTEGER NOT NULL, "vector" JSONB NOT NULL, "vector_hash" VARCHAR(64) NOT NULL, "input_content_hash" VARCHAR(64) NOT NULL,
  "dimension" INTEGER NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("embedding_generation_id", "chunk_id"),
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT,
  FOREIGN KEY ("document_version_id", "embedding_generation_id") REFERENCES "document_embedding_generations"("document_version_id", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("document_version_id", "chunk_id") REFERENCES "document_version_chunks"("document_version_id", "id") ON DELETE RESTRICT
);
CREATE TABLE "document_version_retrieval_pointers" (
  "document_version_id" INTEGER PRIMARY KEY, "embedding_generation_id" INTEGER NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT,
  FOREIGN KEY ("document_version_id", "embedding_generation_id") REFERENCES "document_embedding_generations"("document_version_id", "id") ON DELETE RESTRICT
);
CREATE TABLE "document_version_backfill_audit_runs" (
  "id" SERIAL PRIMARY KEY, "audit_run_ref" VARCHAR(160) NOT NULL UNIQUE, "policy_ref" VARCHAR(64) NOT NULL,
  "report_hash" VARCHAR(64) NOT NULL, "mode" VARCHAR(20) NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("mode" IN ('dry_run', 'apply'))
);
CREATE TABLE "document_version_backfill_audit_items" (
  "id" SERIAL PRIMARY KEY, "audit_run_id" INTEGER NOT NULL, "document_id" INTEGER NOT NULL,
  "document_version_id" INTEGER, "candidate_ref" VARCHAR(160), "input_fingerprint" VARCHAR(64),
  "status" VARCHAR(20) NOT NULL, "failure_code" VARCHAR(100), "manifest" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("audit_run_id", "document_id"),
  FOREIGN KEY ("audit_run_id") REFERENCES "document_version_backfill_audit_runs"("id") ON DELETE RESTRICT,
  FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT
);
CREATE TABLE "document_version_cleanup_audits" (
  "id" SERIAL PRIMARY KEY, "cleanup_ref" VARCHAR(160) NOT NULL UNIQUE, "document_version_ref" VARCHAR(160) NOT NULL,
  "target_ref" VARCHAR(1000) NOT NULL, "reason" VARCHAR(200) NOT NULL, "approved_by_ref" VARCHAR(120) NOT NULL,
  "status" VARCHAR(20) NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "storage_deleted_at" TIMESTAMP(3), "completed_at" TIMESTAMP(3), "failure_code" VARCHAR(100),
  CHECK ("status" IN ('pending', 'storage_deleted', 'completed', 'failed'))
);
CREATE INDEX "document_version_cleanup_audits_ref_status_idx" ON "document_version_cleanup_audits"("document_version_ref", "status");

CREATE OR REPLACE FUNCTION "document_version_reject_ready_mutation"() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.status = 'ready' THEN RAISE EXCEPTION 'ready document version is immutable'; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'ready' THEN RAISE EXCEPTION 'ready document version is immutable'; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'failed' THEN RAISE EXCEPTION 'failed document version is terminal'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER "document_version_immutable_guard" BEFORE UPDATE OR DELETE ON "knowledge_document_versions"
  FOR EACH ROW EXECUTE FUNCTION "document_version_reject_ready_mutation"();
CREATE OR REPLACE FUNCTION "document_embedding_generation_reject_ready_mutation"() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.status = 'ready' THEN RAISE EXCEPTION 'ready retrieval generation is immutable'; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IN ('ready', 'failed') THEN RAISE EXCEPTION 'terminal retrieval generation is immutable'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER "document_embedding_generation_immutable_guard" BEFORE UPDATE OR DELETE ON "document_embedding_generations"
  FOR EACH ROW EXECUTE FUNCTION "document_embedding_generation_reject_ready_mutation"();
CREATE OR REPLACE FUNCTION "document_version_child_reject_ready_mutation"() RETURNS TRIGGER AS $$
DECLARE parent_status VARCHAR(20); version_id INTEGER;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."document_version_id" <> OLD."document_version_id" THEN RAISE EXCEPTION 'document artifact parent is immutable'; END IF;
  IF TG_OP = 'INSERT' THEN version_id := NEW."document_version_id"; ELSE version_id := OLD."document_version_id"; END IF;
  SELECT "status" INTO parent_status FROM "knowledge_document_versions" WHERE "id" = version_id FOR UPDATE;
  IF parent_status = 'ready' THEN RAISE EXCEPTION 'ready document artifact is immutable'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER "document_version_source_immutable_guard" BEFORE INSERT OR UPDATE OR DELETE ON "document_version_sources" FOR EACH ROW EXECUTE FUNCTION "document_version_child_reject_ready_mutation"();
CREATE TRIGGER "document_version_content_immutable_guard" BEFORE INSERT OR UPDATE OR DELETE ON "document_version_contents" FOR EACH ROW EXECUTE FUNCTION "document_version_child_reject_ready_mutation"();
CREATE TRIGGER "document_version_block_immutable_guard" BEFORE INSERT OR UPDATE OR DELETE ON "document_version_blocks" FOR EACH ROW EXECUTE FUNCTION "document_version_child_reject_ready_mutation"();
CREATE TRIGGER "document_version_chunk_immutable_guard" BEFORE INSERT OR UPDATE OR DELETE ON "document_version_chunks" FOR EACH ROW EXECUTE FUNCTION "document_version_child_reject_ready_mutation"();
CREATE TRIGGER "document_outline_version_immutable_guard" BEFORE INSERT OR UPDATE OR DELETE ON "document_outline_versions" FOR EACH ROW EXECUTE FUNCTION "document_version_child_reject_ready_mutation"();
CREATE TRIGGER "document_section_version_immutable_guard" BEFORE INSERT OR UPDATE OR DELETE ON "document_section_versions" FOR EACH ROW EXECUTE FUNCTION "document_version_child_reject_ready_mutation"();
CREATE OR REPLACE FUNCTION "document_embedding_vector_reject_ready_mutation"() RETURNS TRIGGER AS $$
DECLARE generation_id INTEGER; generation_status VARCHAR(20);
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW."document_version_id" <> OLD."document_version_id" OR NEW."embedding_generation_id" <> OLD."embedding_generation_id" OR NEW."chunk_id" <> OLD."chunk_id") THEN RAISE EXCEPTION 'retrieval vector parent is immutable'; END IF;
  IF TG_OP = 'INSERT' THEN generation_id := NEW."embedding_generation_id"; ELSE generation_id := OLD."embedding_generation_id"; END IF;
  SELECT "status" INTO generation_status FROM "document_embedding_generations" WHERE "id" = generation_id FOR UPDATE;
  IF generation_status = 'ready' THEN RAISE EXCEPTION 'ready retrieval vector is immutable'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER "document_embedding_vector_immutable_guard" BEFORE INSERT OR UPDATE OR DELETE ON "document_embedding_vectors" FOR EACH ROW EXECUTE FUNCTION "document_embedding_vector_reject_ready_mutation"();
CREATE OR REPLACE FUNCTION "knowledge_document_ready_pointer_reject_non_ready"() RETURNS TRIGGER AS $$
DECLARE target_status VARCHAR(20);
BEGIN
  IF NEW."current_ready_version_id" IS NULL THEN RETURN NEW; END IF;
  SELECT "status" INTO target_status FROM "knowledge_document_versions" WHERE "id" = NEW."current_ready_version_id";
  IF target_status IS DISTINCT FROM 'ready' THEN RAISE EXCEPTION 'current ready pointer target must be ready'; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER "knowledge_document_ready_pointer_guard" BEFORE INSERT OR UPDATE OF "current_ready_version_id", "current_ready_version_document_id" ON "knowledge_documents"
  FOR EACH ROW EXECUTE FUNCTION "knowledge_document_ready_pointer_reject_non_ready"();
CREATE OR REPLACE FUNCTION "document_version_retrieval_pointer_reject_non_ready"() RETURNS TRIGGER AS $$
DECLARE target_status VARCHAR(20);
BEGIN
  SELECT "status" INTO target_status FROM "document_embedding_generations" WHERE "id" = NEW."embedding_generation_id" FOR UPDATE;
  IF target_status IS DISTINCT FROM 'ready' THEN RAISE EXCEPTION 'retrieval pointer target must be ready'; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER "document_version_retrieval_pointer_guard" BEFORE INSERT OR UPDATE OF "embedding_generation_id" ON "document_version_retrieval_pointers"
  FOR EACH ROW EXECUTE FUNCTION "document_version_retrieval_pointer_reject_non_ready"();
