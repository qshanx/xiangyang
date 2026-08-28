-- #108 expand only. Bindings are explicit, immutable-range references; this migration
-- deliberately does not backfill or infer a binding from names, titles, or similarity.
CREATE TABLE "course_content_scope_bindings" (
  "id" SERIAL NOT NULL,
  "binding_ref" VARCHAR(120) NOT NULL,
  "lesson_id" INTEGER NOT NULL,
  "document_version_id" INTEGER NOT NULL,
  "outline_version_id" INTEGER,
  "section_version_id" INTEGER,
  "scope_fingerprint" VARCHAR(64) NOT NULL,
  "generation" INTEGER NOT NULL,
  "status" VARCHAR(20) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "created_by_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "retired_by_id" INTEGER,
  "retired_at" TIMESTAMP(3),
  "retire_reason" VARCHAR(500),
  "supersedes_binding_id" INTEGER,
  CONSTRAINT "course_content_scope_bindings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "course_content_scope_bindings_status_ck" CHECK ("status" IN ('active', 'retired')),
  CONSTRAINT "course_content_scope_bindings_generation_ck" CHECK ("generation" > 0),
  CONSTRAINT "course_content_scope_bindings_state_version_ck" CHECK ("state_version" > 0),
  CONSTRAINT "course_content_scope_bindings_range_shape_ck" CHECK (
    ("section_version_id" IS NULL OR "outline_version_id" IS NOT NULL)
    AND (("status" = 'active' AND "retired_by_id" IS NULL AND "retired_at" IS NULL AND "retire_reason" IS NULL)
      OR ("status" = 'retired' AND "retired_by_id" IS NOT NULL AND "retired_at" IS NOT NULL AND "retire_reason" IS NOT NULL)))
);

-- The additional candidate keys make the following composite foreign keys an
-- enforceable same-version/same-outline invariant rather than an application convention.
ALTER TABLE "document_section_versions"
  ADD CONSTRAINT "document_section_versions_document_version_id_id_key" UNIQUE ("document_version_id", "id"),
  ADD CONSTRAINT "document_section_versions_dv_ov_id_key" UNIQUE ("document_version_id", "outline_version_id", "id");

CREATE UNIQUE INDEX "course_content_scope_bindings_binding_ref_key"
  ON "course_content_scope_bindings"("binding_ref");
CREATE UNIQUE INDEX "course_content_scope_bindings_scope_fingerprint_generation_key"
  ON "course_content_scope_bindings"("scope_fingerprint", "generation");
CREATE UNIQUE INDEX "course_content_scope_bindings_one_active_scope"
  ON "course_content_scope_bindings"("scope_fingerprint") WHERE "status" = 'active';
CREATE INDEX "course_content_scope_bindings_lesson_status_idx"
  ON "course_content_scope_bindings"("lesson_id", "status");
CREATE INDEX "course_content_scope_bindings_document_version_idx"
  ON "course_content_scope_bindings"("document_version_id");

ALTER TABLE "course_content_scope_bindings"
  ADD CONSTRAINT "course_content_scope_bindings_lesson_fkey"
    FOREIGN KEY ("lesson_id") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "course_content_scope_bindings_document_version_fkey"
    FOREIGN KEY ("document_version_id") REFERENCES "knowledge_document_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "course_content_scope_bindings_outline_same_version_fkey"
    FOREIGN KEY ("document_version_id", "outline_version_id") REFERENCES "document_outline_versions"("document_version_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "course_content_scope_bindings_section_same_outline_fkey"
    FOREIGN KEY ("document_version_id", "outline_version_id", "section_version_id") REFERENCES "document_section_versions"("document_version_id", "outline_version_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "course_content_scope_bindings_created_by_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "course_content_scope_bindings_retired_by_fkey"
    FOREIGN KEY ("retired_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "course_content_scope_bindings_supersedes_fkey"
    FOREIGN KEY ("supersedes_binding_id") REFERENCES "course_content_scope_bindings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- FKs make source rows durable. This trigger covers facts that cross a row
-- boundary: only lessons of a non-archived course may bind, and the immutable
-- range must be ready. Draft/published courses remain bindable for admin setup.
CREATE OR REPLACE FUNCTION "course_content_scope_binding_validate"() RETURNS TRIGGER AS $$
DECLARE lesson_type VARCHAR(20); course_status INTEGER; version_status VARCHAR(20);
BEGIN
  SELECT chapter."type", course."status" INTO lesson_type, course_status
    FROM "chapters" chapter JOIN "courses" course ON course."id" = chapter."course_id"
   WHERE chapter."id" = NEW."lesson_id" FOR KEY SHARE OF chapter, course;
  IF lesson_type IS DISTINCT FROM 'lesson' THEN
    RAISE EXCEPTION 'course content binding target must be a lesson';
  END IF;
  IF course_status IS NOT DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'course content binding target course must not be archived';
  END IF;
  SELECT "status" INTO version_status FROM "knowledge_document_versions" WHERE "id" = NEW."document_version_id" FOR KEY SHARE;
  IF version_status IS DISTINCT FROM 'ready' THEN
    RAISE EXCEPTION 'course content binding document version must be ready';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER "course_content_scope_binding_validate_guard"
  BEFORE INSERT OR UPDATE OF "lesson_id", "document_version_id", "outline_version_id", "section_version_id"
  ON "course_content_scope_bindings" FOR EACH ROW EXECUTE FUNCTION "course_content_scope_binding_validate"();

CREATE TABLE "course_content_scope_binding_idempotencies" (
  "id" SERIAL NOT NULL,
  "actor_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "fingerprint_version" VARCHAR(20) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "binding_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_content_scope_binding_idempotencies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "course_content_scope_binding_idempotencies_actor_key" UNIQUE ("actor_id", "idempotency_key"),
  CONSTRAINT "course_content_scope_binding_idempotencies_actor_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "course_content_scope_binding_idempotencies_binding_fkey" FOREIGN KEY ("binding_id") REFERENCES "course_content_scope_bindings"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "knowledge_point_lesson_reassignments" (
  "id" SERIAL NOT NULL,
  "knowledge_point_id" INTEGER NOT NULL,
  "old_chapter_id" INTEGER NOT NULL,
  "new_lesson_id" INTEGER NOT NULL,
  "expected_updated_at" TIMESTAMP(3) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "actor_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "knowledge_point_lesson_reassignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "knowledge_point_lesson_reassignments_actor_key" UNIQUE ("actor_id", "idempotency_key"),
  CONSTRAINT "knowledge_point_lesson_reassignments_knowledge_point_fkey" FOREIGN KEY ("knowledge_point_id") REFERENCES "knowledge_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "knowledge_point_lesson_reassignments_old_chapter_fkey" FOREIGN KEY ("old_chapter_id") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "knowledge_point_lesson_reassignments_new_lesson_fkey" FOREIGN KEY ("new_lesson_id") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "knowledge_point_lesson_reassignments_actor_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "knowledge_point_lesson_reassignments_point_created_idx"
  ON "knowledge_point_lesson_reassignments"("knowledge_point_id", "created_at");

-- Reassignment is recorded by the write use case, but malformed direct audit
-- inserts must not claim a unit/section or archived course lesson as the target.
CREATE OR REPLACE FUNCTION "knowledge_point_lesson_reassignment_validate"() RETURNS TRIGGER AS $$
DECLARE lesson_type VARCHAR(20); course_status INTEGER;
BEGIN
  SELECT chapter."type", course."status" INTO lesson_type, course_status
    FROM "chapters" chapter JOIN "courses" course ON course."id" = chapter."course_id"
   WHERE chapter."id" = NEW."new_lesson_id" FOR KEY SHARE OF chapter, course;
  IF lesson_type IS DISTINCT FROM 'lesson' THEN
    RAISE EXCEPTION 'knowledge point reassignment target must be a lesson';
  END IF;
  IF course_status IS NOT DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'knowledge point reassignment target course must not be archived';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER "knowledge_point_lesson_reassignment_validate_guard"
  BEFORE INSERT OR UPDATE OF "new_lesson_id" ON "knowledge_point_lesson_reassignments"
  FOR EACH ROW EXECUTE FUNCTION "knowledge_point_lesson_reassignment_validate"();
