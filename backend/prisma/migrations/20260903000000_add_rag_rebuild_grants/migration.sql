-- Additive, one-time authorization records for the narrowly scoped textbook
-- OCR / embedding recovery operator. This migration grants no permission and
-- creates no account; provisioning remains a separate audited production act.
CREATE TABLE "rag_rebuild_grants" (
  "id" SERIAL NOT NULL,
  "user_id" INTEGER NOT NULL,
  "document_id" INTEGER NOT NULL,
  "operation" VARCHAR(20) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "issued_by_ref" VARCHAR(100) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "started_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "failed_at" TIMESTAMP(3),
  "failure_code" VARCHAR(100),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rag_rebuild_grants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "rag_rebuild_grants_operation_check" CHECK ("operation" IN ('ocr', 'reembed')),
  CONSTRAINT "rag_rebuild_grants_status_check" CHECK ("status" IN ('pending', 'running', 'completed', 'failed', 'revoked')),
  CONSTRAINT "rag_rebuild_grants_issued_by_ref_check" CHECK (length(trim("issued_by_ref")) > 0),
  CONSTRAINT "rag_rebuild_grants_timestamps_check" CHECK (
    ("status" = 'pending' AND "started_at" IS NULL AND "completed_at" IS NULL AND "failed_at" IS NULL)
    OR ("status" = 'running' AND "started_at" IS NOT NULL AND "completed_at" IS NULL AND "failed_at" IS NULL)
    OR ("status" = 'completed' AND "started_at" IS NOT NULL AND "completed_at" IS NOT NULL AND "failed_at" IS NULL)
    OR ("status" = 'failed' AND "started_at" IS NOT NULL AND "completed_at" IS NULL AND "failed_at" IS NOT NULL)
    OR ("status" = 'revoked' AND "completed_at" IS NULL AND "failed_at" IS NULL)
  )
);

CREATE UNIQUE INDEX "rag_rebuild_grants_user_id_document_id_operation_key"
  ON "rag_rebuild_grants"("user_id", "document_id", "operation");
CREATE INDEX "rag_rebuild_grants_user_id_status_expires_at_idx"
  ON "rag_rebuild_grants"("user_id", "status", "expires_at");
CREATE INDEX "rag_rebuild_grants_document_id_idx"
  ON "rag_rebuild_grants"("document_id");

ALTER TABLE "rag_rebuild_grants"
  ADD CONSTRAINT "rag_rebuild_grants_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rag_rebuild_grants"
  ADD CONSTRAINT "rag_rebuild_grants_document_id_fkey"
  FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A dedicated operator is useful only while it still has an outstanding,
-- explicit grant. Once all of its grants are terminal, invalidate its sessions
-- and disable the account. The role predicate prevents an accidental grant to
-- an ordinary user from changing that user's account lifecycle.
CREATE OR REPLACE FUNCTION "rag_rebuild_disable_terminal_operator"() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."status" NOT IN ('completed', 'failed', 'revoked') THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "user_roles" ur
    JOIN "roles" r ON r."id" = ur."role_id"
    WHERE ur."user_id" = NEW."user_id" AND r."name" = 'rag_rebuild_operator'
  ) AND NOT EXISTS (
    SELECT 1
    FROM "rag_rebuild_grants" g
    WHERE g."user_id" = NEW."user_id" AND g."status" IN ('pending', 'running')
  ) THEN
    UPDATE "users"
    SET "status" = 0,
        "token_version" = "token_version" + 1,
        "updated_at" = CURRENT_TIMESTAMP
    WHERE "id" = NEW."user_id" AND "status" = 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "rag_rebuild_disable_terminal_operator"
  AFTER UPDATE OF "status" ON "rag_rebuild_grants"
  FOR EACH ROW EXECUTE FUNCTION "rag_rebuild_disable_terminal_operator"();
