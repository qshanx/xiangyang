-- #511 foundation: append-only question attempts feed learner portraits, while
-- published test items retain exact textbook evidence for versioned RAG reads.

CREATE UNIQUE INDEX "document_version_blocks_document_version_id_id_key"
  ON "document_version_blocks"("document_version_id", "id");

CREATE TABLE "learner_question_attempts" (
  "id" SERIAL NOT NULL,
  "attempt_ref" VARCHAR(120) NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "question_id" INTEGER NOT NULL,
  "question_set_version_item_id" INTEGER,
  "source_type" VARCHAR(30) NOT NULL,
  "source_ref" VARCHAR(160) NOT NULL,
  "attempt_number" INTEGER NOT NULL DEFAULT 1,
  "question_content_version" INTEGER NOT NULL,
  "question_content_hash" CHAR(64) NOT NULL,
  "submitted_answer" JSONB NOT NULL,
  "outcome" VARCHAR(20) NOT NULL,
  "earned_score" DECIMAL(8,2) NOT NULL,
  "max_score" DECIMAL(8,2) NOT NULL,
  "duration_seconds" INTEGER,
  "knowledge_point_count" INTEGER NOT NULL,
  "submitted_at" TIMESTAMP(3) NOT NULL,
  "graded_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learner_question_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learner_question_attempts_source_type_check" CHECK ("source_type" IN ('question_set', 'learning_round', 'wrong_question', 'practice')),
  CONSTRAINT "learner_question_attempts_source_snapshot_check" CHECK (("source_type" = 'question_set') = ("question_set_version_item_id" IS NOT NULL)),
  CONSTRAINT "learner_question_attempts_attempt_number_check" CHECK ("attempt_number" > 0),
  CONSTRAINT "learner_question_attempts_question_content_version_check" CHECK ("question_content_version" > 0),
  CONSTRAINT "learner_question_attempts_question_content_hash_check" CHECK ("question_content_hash" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "learner_question_attempts_outcome_check" CHECK ("outcome" IN ('correct', 'incorrect', 'partial')),
  CONSTRAINT "learner_question_attempts_score_check" CHECK ("max_score" > 0 AND "earned_score" >= 0 AND "earned_score" <= "max_score"),
  CONSTRAINT "learner_question_attempts_duration_check" CHECK ("duration_seconds" IS NULL OR "duration_seconds" >= 0),
  CONSTRAINT "learner_question_attempts_knowledge_point_count_check" CHECK ("knowledge_point_count" > 0),
  CONSTRAINT "learner_question_attempts_graded_at_check" CHECK ("graded_at" >= "submitted_at")
);

CREATE UNIQUE INDEX "learner_question_attempts_attempt_ref_key" ON "learner_question_attempts"("attempt_ref");
CREATE UNIQUE INDEX "learner_question_attempts_source_question_attempt_key" ON "learner_question_attempts"("learner_id", "source_ref", "question_id", "attempt_number");
CREATE INDEX "learner_question_attempts_learner_question_submitted_at_idx" ON "learner_question_attempts"("learner_id", "question_id", "submitted_at");
CREATE INDEX "learner_question_attempts_learner_submitted_at_idx" ON "learner_question_attempts"("learner_id", "submitted_at");
CREATE INDEX "learner_question_attempts_question_set_version_item_id_idx" ON "learner_question_attempts"("question_set_version_item_id");

ALTER TABLE "learner_question_attempts"
  ADD CONSTRAINT "learner_question_attempts_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "learner_question_attempts_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "learner_question_attempts_question_set_version_item_id_fkey" FOREIGN KEY ("question_set_version_item_id") REFERENCES "question_set_version_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "learner_question_attempt_knowledge_points" (
  "id" SERIAL NOT NULL,
  "attempt_id" INTEGER NOT NULL,
  "knowledge_point_id" INTEGER NOT NULL,
  "weight" DECIMAL(5,4) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learner_question_attempt_knowledge_points_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learner_question_attempt_knowledge_points_weight_check" CHECK ("weight" > 0 AND "weight" <= 1)
);

CREATE UNIQUE INDEX "learner_question_attempt_knowledge_points_attempt_id_knowledge_point_id_key" ON "learner_question_attempt_knowledge_points"("attempt_id", "knowledge_point_id");
CREATE INDEX "learner_question_attempt_knowledge_points_knowledge_point_id_attempt_id_idx" ON "learner_question_attempt_knowledge_points"("knowledge_point_id", "attempt_id");

ALTER TABLE "learner_question_attempt_knowledge_points"
  ADD CONSTRAINT "learner_question_attempt_knowledge_points_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "learner_question_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "learner_question_attempt_knowledge_points_knowledge_point_id_fkey" FOREIGN KEY ("knowledge_point_id") REFERENCES "knowledge_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "learner_knowledge_point_snapshots" (
  "id" SERIAL NOT NULL,
  "snapshot_ref" VARCHAR(120) NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "knowledge_point_id" INTEGER NOT NULL,
  "through_attempt_id" INTEGER NOT NULL,
  "calculation_version" VARCHAR(40) NOT NULL,
  "attempt_count" INTEGER NOT NULL,
  "correct_count" INTEGER NOT NULL,
  "incorrect_count" INTEGER NOT NULL,
  "partial_count" INTEGER NOT NULL,
  "total_earned_score" DECIMAL(12,2) NOT NULL,
  "total_max_score" DECIMAL(12,2) NOT NULL,
  "mastery_score_bps" INTEGER NOT NULL,
  "last_attempt_at" TIMESTAMP(3) NOT NULL,
  "last_incorrect_at" TIMESTAMP(3),
  "calculated_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learner_knowledge_point_snapshots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learner_knowledge_point_snapshots_count_check" CHECK ("attempt_count" > 0 AND "correct_count" >= 0 AND "incorrect_count" >= 0 AND "partial_count" >= 0 AND "correct_count" + "incorrect_count" + "partial_count" = "attempt_count"),
  CONSTRAINT "learner_knowledge_point_snapshots_score_check" CHECK ("total_earned_score" >= 0 AND "total_max_score" > 0 AND "total_earned_score" <= "total_max_score"),
  CONSTRAINT "learner_knowledge_point_snapshots_mastery_score_check" CHECK ("mastery_score_bps" BETWEEN 0 AND 10000),
  CONSTRAINT "learner_knowledge_point_snapshots_last_incorrect_check" CHECK ("last_incorrect_at" IS NULL OR "last_incorrect_at" <= "last_attempt_at")
);

CREATE UNIQUE INDEX "learner_knowledge_point_snapshots_snapshot_ref_key" ON "learner_knowledge_point_snapshots"("snapshot_ref");
CREATE UNIQUE INDEX "learner_knowledge_point_snapshots_through_attempt_key" ON "learner_knowledge_point_snapshots"("learner_id", "knowledge_point_id", "through_attempt_id", "calculation_version");
CREATE INDEX "learner_knowledge_point_snapshots_learner_knowledge_point_calculated_at_idx" ON "learner_knowledge_point_snapshots"("learner_id", "knowledge_point_id", "calculated_at");
CREATE INDEX "learner_knowledge_point_snapshots_knowledge_point_calculated_at_idx" ON "learner_knowledge_point_snapshots"("knowledge_point_id", "calculated_at");

ALTER TABLE "learner_knowledge_point_snapshots"
  ADD CONSTRAINT "learner_knowledge_point_snapshots_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "learner_knowledge_point_snapshots_knowledge_point_id_fkey" FOREIGN KEY ("knowledge_point_id") REFERENCES "knowledge_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "learner_knowledge_point_snapshots_through_attempt_id_fkey" FOREIGN KEY ("through_attempt_id") REFERENCES "learner_question_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "question_set_version_item_rag_evidence" (
  "id" SERIAL NOT NULL,
  "evidence_ref" VARCHAR(120) NOT NULL,
  "question_set_version_item_id" INTEGER NOT NULL,
  "knowledge_point_id" INTEGER NOT NULL,
  "course_content_scope_binding_id" INTEGER NOT NULL,
  "document_version_id" INTEGER NOT NULL,
  "document_version_block_id" INTEGER NOT NULL,
  "evidence_role" VARCHAR(30) NOT NULL,
  "block_content_hash" CHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_set_version_item_rag_evidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_set_version_item_rag_evidence_role_check" CHECK ("evidence_role" IN ('concept', 'rule', 'worked_example')),
  CONSTRAINT "question_set_version_item_rag_evidence_block_content_hash_check" CHECK ("block_content_hash" ~ '^[0-9a-f]{64}$')
);

CREATE UNIQUE INDEX "question_set_version_item_rag_evidence_evidence_ref_key" ON "question_set_version_item_rag_evidence"("evidence_ref");
CREATE UNIQUE INDEX "question_set_version_item_rag_evidence_item_block_key" ON "question_set_version_item_rag_evidence"("question_set_version_item_id", "document_version_block_id");
CREATE INDEX "question_set_version_item_rag_evidence_knowledge_point_document_version_idx" ON "question_set_version_item_rag_evidence"("knowledge_point_id", "document_version_id");

ALTER TABLE "question_set_version_item_rag_evidence"
  ADD CONSTRAINT "question_set_version_item_rag_evidence_item_id_fkey" FOREIGN KEY ("question_set_version_item_id") REFERENCES "question_set_version_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_set_version_item_rag_evidence_knowledge_point_id_fkey" FOREIGN KEY ("knowledge_point_id") REFERENCES "knowledge_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_set_version_item_rag_evidence_binding_id_fkey" FOREIGN KEY ("course_content_scope_binding_id") REFERENCES "course_content_scope_bindings"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "question_set_version_item_rag_evidence_document_version_block_fkey" FOREIGN KEY ("document_version_id", "document_version_block_id") REFERENCES "document_version_blocks"("document_version_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "learner_question_attempt_validate_snapshot"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE expected_question_id INTEGER; expected_content_version INTEGER; expected_content_hash CHAR(64);
BEGIN
  IF NEW."question_set_version_item_id" IS NOT NULL THEN
    SELECT "question_id", "question_content_version", "question_content_hash"
      INTO expected_question_id, expected_content_version, expected_content_hash
      FROM "question_set_version_items" WHERE "id" = NEW."question_set_version_item_id";
  ELSE
    SELECT "id", "content_version", "content_hash"
      INTO expected_question_id, expected_content_version, expected_content_hash
      FROM "questions" WHERE "id" = NEW."question_id";
  END IF;
  IF expected_question_id IS DISTINCT FROM NEW."question_id"
    OR expected_content_version IS DISTINCT FROM NEW."question_content_version"
    OR expected_content_hash IS DISTINCT FROM NEW."question_content_hash" THEN
    RAISE EXCEPTION 'learner attempt does not match its frozen question snapshot';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "learner_question_attempts_snapshot_guard"
  BEFORE INSERT ON "learner_question_attempts"
  FOR EACH ROW EXECUTE FUNCTION "learner_question_attempt_validate_snapshot"();

CREATE FUNCTION "learner_question_attempt_validate_knowledge_points"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE target_attempt_id INTEGER; expected_count INTEGER; attempt_question_id INTEGER; target_knowledge_point_id INTEGER; link_count INTEGER;
BEGIN
  IF TG_TABLE_NAME = 'learner_question_attempts' THEN
    target_attempt_id := NEW."id";
  ELSE
    target_attempt_id := NEW."attempt_id";
  END IF;
  SELECT "knowledge_point_count", "question_id" INTO expected_count, attempt_question_id
    FROM "learner_question_attempts" WHERE "id" = target_attempt_id;
  SELECT count(*) INTO link_count FROM "learner_question_attempt_knowledge_points" WHERE "attempt_id" = target_attempt_id;
  IF expected_count IS DISTINCT FROM link_count THEN
    RAISE EXCEPTION 'learner attempt knowledge point count is incomplete';
  END IF;
  FOR target_knowledge_point_id IN
    SELECT "knowledge_point_id" FROM "learner_question_attempt_knowledge_points" WHERE "attempt_id" = target_attempt_id
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM "questions" q WHERE q."id" = attempt_question_id AND q."knowledge_point_id" = target_knowledge_point_id
      UNION ALL
      SELECT 1 FROM "question_knowledge_points" qkp WHERE qkp."question_id" = attempt_question_id AND qkp."knowledge_point_id" = target_knowledge_point_id
    ) THEN
      RAISE EXCEPTION 'learner attempt knowledge point is not assigned to its question';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "learner_question_attempts_knowledge_point_count_guard"
  AFTER INSERT ON "learner_question_attempts" DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "learner_question_attempt_validate_knowledge_points"();
CREATE CONSTRAINT TRIGGER "learner_question_attempt_knowledge_points_guard"
  AFTER INSERT ON "learner_question_attempt_knowledge_points" DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "learner_question_attempt_validate_knowledge_points"();

CREATE FUNCTION "learner_question_attempt_reject_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'learner question attempts are immutable';
END;
$$;
CREATE TRIGGER "learner_question_attempts_immutable_guard"
  BEFORE UPDATE OR DELETE ON "learner_question_attempts"
  FOR EACH ROW EXECUTE FUNCTION "learner_question_attempt_reject_mutation"();
CREATE TRIGGER "learner_question_attempt_knowledge_points_immutable_guard"
  BEFORE UPDATE OR DELETE ON "learner_question_attempt_knowledge_points"
  FOR EACH ROW EXECUTE FUNCTION "learner_question_attempt_reject_mutation"();

CREATE FUNCTION "learner_knowledge_point_snapshot_validate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE attempt_learner_id INTEGER; attempt_submitted_at TIMESTAMP(3);
BEGIN
  SELECT "learner_id", "submitted_at" INTO attempt_learner_id, attempt_submitted_at
    FROM "learner_question_attempts" WHERE "id" = NEW."through_attempt_id";
  IF attempt_learner_id IS DISTINCT FROM NEW."learner_id"
    OR NOT EXISTS (SELECT 1 FROM "learner_question_attempt_knowledge_points" WHERE "attempt_id" = NEW."through_attempt_id" AND "knowledge_point_id" = NEW."knowledge_point_id")
    OR NEW."last_attempt_at" < attempt_submitted_at
    OR NEW."calculated_at" < attempt_submitted_at THEN
    RAISE EXCEPTION 'learner knowledge point snapshot is inconsistent with its source attempt';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "learner_knowledge_point_snapshots_source_guard"
  BEFORE INSERT ON "learner_knowledge_point_snapshots"
  FOR EACH ROW EXECUTE FUNCTION "learner_knowledge_point_snapshot_validate"();
CREATE TRIGGER "learner_knowledge_point_snapshots_immutable_guard"
  BEFORE UPDATE OR DELETE ON "learner_knowledge_point_snapshots"
  FOR EACH ROW EXECUTE FUNCTION "learner_question_attempt_reject_mutation"();

CREATE FUNCTION "question_set_version_item_rag_evidence_validate"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE item_question_id INTEGER; version_status VARCHAR(30); item_lesson_id INTEGER; block_hash CHAR(64); document_status VARCHAR(20); binding_lesson_id INTEGER; binding_document_version_id INTEGER; binding_status VARCHAR(20);
BEGIN
  SELECT qsvi."question_id", qsv."status", qsv."lesson_id" INTO item_question_id, version_status, item_lesson_id
    FROM "question_set_version_items" qsvi JOIN "question_set_versions" qsv ON qsv."id" = qsvi."question_set_version_id"
    WHERE qsvi."id" = NEW."question_set_version_item_id";
  SELECT "lesson_id", "document_version_id", "status" INTO binding_lesson_id, binding_document_version_id, binding_status
    FROM "course_content_scope_bindings" WHERE "id" = NEW."course_content_scope_binding_id";
  SELECT dvb."content_hash", kdv."status" INTO block_hash, document_status
    FROM "document_version_blocks" dvb JOIN "knowledge_document_versions" kdv ON kdv."id" = dvb."document_version_id"
    WHERE dvb."document_version_id" = NEW."document_version_id" AND dvb."id" = NEW."document_version_block_id";
  IF version_status IS DISTINCT FROM 'draft' OR document_status IS DISTINCT FROM 'ready' OR binding_status IS DISTINCT FROM 'active'
    OR binding_lesson_id IS DISTINCT FROM item_lesson_id OR binding_document_version_id IS DISTINCT FROM NEW."document_version_id"
    OR block_hash IS DISTINCT FROM NEW."block_content_hash"
    OR NOT EXISTS (
      SELECT 1 FROM "questions" q WHERE q."id" = item_question_id AND q."knowledge_point_id" = NEW."knowledge_point_id"
      UNION ALL
      SELECT 1 FROM "question_knowledge_points" qkp WHERE qkp."question_id" = item_question_id AND qkp."knowledge_point_id" = NEW."knowledge_point_id"
    ) THEN
    RAISE EXCEPTION 'question RAG evidence is inconsistent with its frozen question or document version';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "question_set_version_item_rag_evidence_guard"
  BEFORE INSERT OR UPDATE ON "question_set_version_item_rag_evidence"
  FOR EACH ROW EXECUTE FUNCTION "question_set_version_item_rag_evidence_validate"();

CREATE FUNCTION "question_set_version_item_rag_evidence_prevent_published_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE version_status VARCHAR(30); item_id INTEGER;
BEGIN
  item_id := CASE WHEN TG_OP = 'DELETE' THEN OLD."question_set_version_item_id" ELSE NEW."question_set_version_item_id" END;
  SELECT qsv."status" INTO version_status
    FROM "question_set_version_items" qsvi JOIN "question_set_versions" qsv ON qsv."id" = qsvi."question_set_version_id"
    WHERE qsvi."id" = item_id;
  IF version_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'published question set version RAG evidence is immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "question_set_version_item_rag_evidence_published_immutable_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "question_set_version_item_rag_evidence"
  FOR EACH ROW EXECUTE FUNCTION "question_set_version_item_rag_evidence_prevent_published_mutation"();
