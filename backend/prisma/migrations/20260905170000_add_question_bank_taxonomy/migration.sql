CREATE TABLE "textbook_editions" (
  "id" SERIAL NOT NULL,
  "code" VARCHAR(80) NOT NULL,
  "textbook_id" INTEGER NOT NULL,
  "grade_id" INTEGER NOT NULL,
  "subject_id" INTEGER NOT NULL,
  "edition_label" VARCHAR(100) NOT NULL,
  "volume_label" VARCHAR(50) NOT NULL,
  "revision_year" INTEGER,
  "status" VARCHAR(30) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "textbook_editions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "textbook_editions_status_check" CHECK ("status" IN ('active', 'retired')),
  CONSTRAINT "textbook_editions_revision_year_check" CHECK ("revision_year" IS NULL OR "revision_year" BETWEEN 1900 AND 3000)
);

CREATE UNIQUE INDEX "textbook_editions_code_key" ON "textbook_editions"("code");
CREATE UNIQUE INDEX "textbook_editions_identity_key"
  ON "textbook_editions"("textbook_id", "grade_id", "subject_id", "edition_label", "volume_label");
CREATE INDEX "textbook_editions_grade_id_subject_id_status_idx" ON "textbook_editions"("grade_id", "subject_id", "status");

ALTER TABLE "textbook_editions"
  ADD CONSTRAINT "textbook_editions_textbook_id_fkey" FOREIGN KEY ("textbook_id") REFERENCES "textbooks"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "textbook_editions_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "textbook_editions_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "courses" ADD COLUMN "textbook_edition_id" INTEGER;
ALTER TABLE "courses"
  ADD CONSTRAINT "courses_textbook_edition_id_fkey" FOREIGN KEY ("textbook_edition_id") REFERENCES "textbook_editions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "courses_textbook_edition_id_idx" ON "courses"("textbook_edition_id");

CREATE FUNCTION "question_taxonomy_validate_course_textbook_edition"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE edition_textbook_id INTEGER; edition_grade_id INTEGER; edition_subject_id INTEGER;
BEGIN
  IF NEW."textbook_edition_id" IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT "textbook_id", "grade_id", "subject_id"
    INTO edition_textbook_id, edition_grade_id, edition_subject_id
    FROM "textbook_editions" WHERE "id" = NEW."textbook_edition_id";
  IF edition_grade_id IS DISTINCT FROM NEW."grade_id"
    OR edition_subject_id IS DISTINCT FROM NEW."subject_id"
    OR (NEW."textbook_id" IS NOT NULL AND edition_textbook_id IS DISTINCT FROM NEW."textbook_id") THEN
    RAISE EXCEPTION 'course textbook edition is inconsistent with course taxonomy';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "courses_textbook_edition_guard"
  BEFORE INSERT OR UPDATE OF "textbook_id", "textbook_edition_id", "grade_id", "subject_id"
  ON "courses" FOR EACH ROW EXECUTE FUNCTION "question_taxonomy_validate_course_textbook_edition"();

ALTER TABLE "questions" ADD COLUMN "estimated_duration_seconds" INTEGER;
ALTER TABLE "questions"
  ADD CONSTRAINT "questions_estimated_duration_seconds_check" CHECK ("estimated_duration_seconds" IS NULL OR "estimated_duration_seconds" > 0);

CREATE TABLE "question_import_batches" (
  "id" SERIAL NOT NULL,
  "batch_ref" VARCHAR(100) NOT NULL,
  "question_bank_id" INTEGER NOT NULL,
  "course_id" INTEGER NOT NULL,
  "lesson_id" INTEGER NOT NULL,
  "primary_knowledge_point_id" INTEGER NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "kind" VARCHAR(30) NOT NULL,
  "source_kind" VARCHAR(30) NOT NULL,
  "source_digest" CHAR(64) NOT NULL,
  "classification_suggestion" JSONB,
  "classification_suggested_at" TIMESTAMP(3),
  "classification_status" VARCHAR(30) NOT NULL DEFAULT 'draft',
  "created_by_id" INTEGER NOT NULL,
  "confirmed_by_id" INTEGER,
  "confirmed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_import_batches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_import_batches_kind_check" CHECK ("kind" IN ('unit_test', 'midterm', 'final', 'custom')),
  CONSTRAINT "question_import_batches_source_kind_check" CHECK ("source_kind" IN ('teacher_markdown', 'ai_assisted', 'manual', 'legacy')),
  CONSTRAINT "question_import_batches_source_digest_check" CHECK ("source_digest" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "question_import_batches_classification_status_check" CHECK ("classification_status" IN ('draft', 'suggested', 'confirmed', 'rejected')),
  CONSTRAINT "question_import_batches_confirmation_check" CHECK (("classification_status" = 'confirmed') = ("confirmed_by_id" IS NOT NULL AND "confirmed_at" IS NOT NULL))
);

CREATE UNIQUE INDEX "question_import_batches_batch_ref_key" ON "question_import_batches"("batch_ref");
CREATE UNIQUE INDEX "question_import_batches_scope_digest_key"
  ON "question_import_batches"("question_bank_id", "course_id", "lesson_id", "primary_knowledge_point_id", "source_digest");
CREATE INDEX "question_import_batches_scope_status_idx"
  ON "question_import_batches"("course_id", "lesson_id", "primary_knowledge_point_id", "classification_status");
CREATE INDEX "question_import_batches_created_by_id_created_at_idx" ON "question_import_batches"("created_by_id", "created_at");

ALTER TABLE "question_import_batches"
  ADD CONSTRAINT "question_import_batches_question_bank_id_fkey" FOREIGN KEY ("question_bank_id") REFERENCES "question_banks"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_import_batches_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_import_batches_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_import_batches_primary_knowledge_point_id_fkey" FOREIGN KEY ("primary_knowledge_point_id") REFERENCES "knowledge_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_import_batches_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_import_batches_confirmed_by_id_fkey" FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "question_import_batch_items" (
  "id" SERIAL NOT NULL,
  "import_batch_id" INTEGER NOT NULL,
  "question_id" INTEGER NOT NULL,
  "ordinal" INTEGER NOT NULL,
  "question_content_version" INTEGER NOT NULL,
  "question_content_hash" CHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_import_batch_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_import_batch_items_ordinal_check" CHECK ("ordinal" > 0),
  CONSTRAINT "question_import_batch_items_question_content_version_check" CHECK ("question_content_version" > 0),
  CONSTRAINT "question_import_batch_items_question_content_hash_check" CHECK ("question_content_hash" ~ '^[0-9a-f]{64}$')
);

CREATE UNIQUE INDEX "question_import_batch_items_import_batch_id_question_id_key" ON "question_import_batch_items"("import_batch_id", "question_id");
CREATE UNIQUE INDEX "question_import_batch_items_import_batch_id_ordinal_key" ON "question_import_batch_items"("import_batch_id", "ordinal");
CREATE INDEX "question_import_batch_items_question_id_idx" ON "question_import_batch_items"("question_id");
ALTER TABLE "question_import_batch_items"
  ADD CONSTRAINT "question_import_batch_items_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "question_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_import_batch_items_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "question_sets" (
  "id" SERIAL NOT NULL,
  "set_ref" VARCHAR(100) NOT NULL,
  "question_bank_id" INTEGER NOT NULL,
  "course_id" INTEGER NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "kind" VARCHAR(30) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'draft',
  "created_by_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "question_sets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_sets_kind_check" CHECK ("kind" IN ('unit_test', 'midterm', 'final', 'custom')),
  CONSTRAINT "question_sets_status_check" CHECK ("status" IN ('draft', 'published', 'retired'))
);

CREATE UNIQUE INDEX "question_sets_set_ref_key" ON "question_sets"("set_ref");
CREATE INDEX "question_sets_course_id_kind_status_updated_at_idx" ON "question_sets"("course_id", "kind", "status", "updated_at");
CREATE INDEX "question_sets_question_bank_id_title_idx" ON "question_sets"("question_bank_id", "title");
ALTER TABLE "question_sets"
  ADD CONSTRAINT "question_sets_question_bank_id_fkey" FOREIGN KEY ("question_bank_id") REFERENCES "question_banks"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_sets_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_sets_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "question_set_versions" (
  "id" SERIAL NOT NULL,
  "question_set_id" INTEGER NOT NULL,
  "version" INTEGER NOT NULL,
  "lesson_id" INTEGER NOT NULL,
  "primary_knowledge_point_id" INTEGER NOT NULL,
  "import_batch_id" INTEGER,
  "status" VARCHAR(30) NOT NULL DEFAULT 'draft',
  "created_by_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMP(3),
  CONSTRAINT "question_set_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_set_versions_version_check" CHECK ("version" > 0),
  CONSTRAINT "question_set_versions_status_check" CHECK ("status" IN ('draft', 'published', 'retired')),
  CONSTRAINT "question_set_versions_published_at_check" CHECK (("status" = 'published') = ("published_at" IS NOT NULL))
);

CREATE UNIQUE INDEX "question_set_versions_question_set_id_version_key" ON "question_set_versions"("question_set_id", "version");
CREATE INDEX "question_set_versions_target_status_idx" ON "question_set_versions"("lesson_id", "primary_knowledge_point_id", "status");
ALTER TABLE "question_set_versions"
  ADD CONSTRAINT "question_set_versions_question_set_id_fkey" FOREIGN KEY ("question_set_id") REFERENCES "question_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_set_versions_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_set_versions_primary_knowledge_point_id_fkey" FOREIGN KEY ("primary_knowledge_point_id") REFERENCES "knowledge_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_set_versions_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "question_import_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_set_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "question_set_version_items" (
  "id" SERIAL NOT NULL,
  "question_set_version_id" INTEGER NOT NULL,
  "question_id" INTEGER NOT NULL,
  "ordinal" INTEGER NOT NULL,
  "question_content_version" INTEGER NOT NULL,
  "question_content_hash" CHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_set_version_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_set_version_items_ordinal_check" CHECK ("ordinal" > 0),
  CONSTRAINT "question_set_version_items_question_content_version_check" CHECK ("question_content_version" > 0),
  CONSTRAINT "question_set_version_items_question_content_hash_check" CHECK ("question_content_hash" ~ '^[0-9a-f]{64}$')
);

CREATE UNIQUE INDEX "question_set_version_items_version_question_key" ON "question_set_version_items"("question_set_version_id", "question_id");
CREATE UNIQUE INDEX "question_set_version_items_question_set_version_id_ordinal_key" ON "question_set_version_items"("question_set_version_id", "ordinal");
CREATE INDEX "question_set_version_items_question_id_idx" ON "question_set_version_items"("question_id");
ALTER TABLE "question_set_version_items"
  ADD CONSTRAINT "question_set_version_items_question_set_version_id_fkey" FOREIGN KEY ("question_set_version_id") REFERENCES "question_set_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_set_version_items_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "question_taxonomy_validate_import_batch"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE bank_course_id INTEGER; lesson_course_id INTEGER; point_lesson_id INTEGER;
BEGIN
  SELECT "course_id" INTO bank_course_id FROM "question_banks" WHERE "id" = NEW."question_bank_id";
  SELECT "course_id" INTO lesson_course_id FROM "chapters" WHERE "id" = NEW."lesson_id";
  SELECT "chapter_id" INTO point_lesson_id FROM "knowledge_points" WHERE "id" = NEW."primary_knowledge_point_id";
  IF bank_course_id IS DISTINCT FROM NEW."course_id" OR lesson_course_id IS DISTINCT FROM NEW."course_id" OR point_lesson_id IS DISTINCT FROM NEW."lesson_id" THEN
    RAISE EXCEPTION 'question import batch scope is inconsistent';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "question_import_batches_scope_guard"
  BEFORE INSERT OR UPDATE OF "question_bank_id", "course_id", "lesson_id", "primary_knowledge_point_id"
  ON "question_import_batches" FOR EACH ROW EXECUTE FUNCTION "question_taxonomy_validate_import_batch"();

CREATE FUNCTION "question_taxonomy_validate_question_set"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE bank_course_id INTEGER;
BEGIN
  SELECT "course_id" INTO bank_course_id FROM "question_banks" WHERE "id" = NEW."question_bank_id";
  IF bank_course_id IS DISTINCT FROM NEW."course_id" THEN
    RAISE EXCEPTION 'question set course does not match question bank';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "question_sets_scope_guard"
  BEFORE INSERT OR UPDATE OF "question_bank_id", "course_id"
  ON "question_sets" FOR EACH ROW EXECUTE FUNCTION "question_taxonomy_validate_question_set"();

CREATE FUNCTION "question_taxonomy_validate_question_set_version"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE set_course_id INTEGER; lesson_course_id INTEGER; point_lesson_id INTEGER; batch_course_id INTEGER; batch_lesson_id INTEGER; batch_point_id INTEGER;
BEGIN
  SELECT "course_id" INTO set_course_id FROM "question_sets" WHERE "id" = NEW."question_set_id";
  SELECT "course_id" INTO lesson_course_id FROM "chapters" WHERE "id" = NEW."lesson_id";
  SELECT "chapter_id" INTO point_lesson_id FROM "knowledge_points" WHERE "id" = NEW."primary_knowledge_point_id";
  IF set_course_id IS DISTINCT FROM lesson_course_id OR point_lesson_id IS DISTINCT FROM NEW."lesson_id" THEN
    RAISE EXCEPTION 'question set version scope is inconsistent';
  END IF;
  IF NEW."import_batch_id" IS NOT NULL THEN
    SELECT "course_id", "lesson_id", "primary_knowledge_point_id" INTO batch_course_id, batch_lesson_id, batch_point_id FROM "question_import_batches" WHERE "id" = NEW."import_batch_id";
    IF batch_course_id IS DISTINCT FROM set_course_id OR batch_lesson_id IS DISTINCT FROM NEW."lesson_id" OR batch_point_id IS DISTINCT FROM NEW."primary_knowledge_point_id" THEN
      RAISE EXCEPTION 'question set version import batch scope is inconsistent';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "question_set_versions_scope_guard"
  BEFORE INSERT OR UPDATE OF "question_set_id", "lesson_id", "primary_knowledge_point_id", "import_batch_id"
  ON "question_set_versions" FOR EACH ROW EXECUTE FUNCTION "question_taxonomy_validate_question_set_version"();

CREATE FUNCTION "question_taxonomy_validate_item_question_bank"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE expected_bank_id INTEGER; actual_question_bank_id INTEGER; actual_content_version INTEGER; actual_content_hash CHAR(64);
BEGIN
  IF TG_TABLE_NAME = 'question_import_batch_items' THEN
    SELECT "question_bank_id" INTO expected_bank_id FROM "question_import_batches" WHERE "id" = NEW."import_batch_id";
  ELSE
    SELECT qs."question_bank_id" INTO expected_bank_id
      FROM "question_set_versions" qsv JOIN "question_sets" qs ON qs."id" = qsv."question_set_id"
      WHERE qsv."id" = NEW."question_set_version_id";
  END IF;
  SELECT "question_bank_id", "content_version", "content_hash"
    INTO actual_question_bank_id, actual_content_version, actual_content_hash
    FROM "questions" WHERE "id" = NEW."question_id";
  IF expected_bank_id IS DISTINCT FROM actual_question_bank_id
    OR actual_content_version IS DISTINCT FROM NEW."question_content_version"
    OR actual_content_hash IS DISTINCT FROM NEW."question_content_hash" THEN
    RAISE EXCEPTION 'question taxonomy item does not match its question bank or content snapshot';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "question_import_batch_items_question_bank_guard"
  BEFORE INSERT OR UPDATE OF "import_batch_id", "question_id", "ordinal", "question_content_version", "question_content_hash"
  ON "question_import_batch_items" FOR EACH ROW EXECUTE FUNCTION "question_taxonomy_validate_item_question_bank"();

CREATE TRIGGER "question_set_version_items_question_bank_guard"
  BEFORE INSERT OR UPDATE OF "question_set_version_id", "question_id", "ordinal", "question_content_version", "question_content_hash"
  ON "question_set_version_items" FOR EACH ROW EXECUTE FUNCTION "question_taxonomy_validate_item_question_bank"();

CREATE FUNCTION "question_taxonomy_prevent_published_version_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" = 'published' THEN
    RAISE EXCEPTION 'published question set versions are immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "question_set_versions_published_immutable_guard"
  BEFORE UPDATE OR DELETE ON "question_set_versions"
  FOR EACH ROW EXECUTE FUNCTION "question_taxonomy_prevent_published_version_mutation"();

CREATE FUNCTION "question_taxonomy_prevent_published_item_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE version_status VARCHAR(30); version_id INTEGER;
BEGIN
  version_id := CASE WHEN TG_OP = 'DELETE' THEN OLD."question_set_version_id" ELSE NEW."question_set_version_id" END;
  SELECT "status" INTO version_status FROM "question_set_versions" WHERE "id" = version_id;
  IF version_status = 'published' THEN
    RAISE EXCEPTION 'published question set version items are immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "question_set_version_items_published_immutable_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "question_set_version_items"
  FOR EACH ROW EXECUTE FUNCTION "question_taxonomy_prevent_published_item_mutation"();
