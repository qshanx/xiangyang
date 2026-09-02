-- Server-owned pre-class and post-class assessment state. This is separate
-- from learning_rounds because a pre-class diagnostic can concern a completed
-- prior lesson before a new round is started.
CREATE TABLE "learning_assessments" (
  "id" SERIAL NOT NULL,
  "assessment_ref" VARCHAR(100) NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "learning_round_id" INTEGER,
  "lesson_id" INTEGER NOT NULL,
  "course_id" INTEGER NOT NULL,
  "knowledge_point_id" INTEGER,
  "kind" VARCHAR(20) NOT NULL,
  "state" VARCHAR(20) NOT NULL,
  "business_key" VARCHAR(160) NOT NULL,
  "selection_ref" VARCHAR(100),
  "question_snapshot" JSONB NOT NULL,
  "answer_snapshot" JSONB,
  "outcome_snapshot" JSONB,
  "evidence_ref" VARCHAR(100),
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "started_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "learning_assessments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_assessments_ref_ck" CHECK ("assessment_ref" ~ '^learning-assessment:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  CONSTRAINT "learning_assessments_kind_ck" CHECK ("kind" IN ('pre_class', 'post_class')),
  CONSTRAINT "learning_assessments_state_ck" CHECK ("state" IN ('created', 'in_progress', 'checking', 'completed')),
  CONSTRAINT "learning_assessments_snapshot_ck" CHECK (jsonb_typeof("question_snapshot") = 'object'),
  CONSTRAINT "learning_assessments_version_ck" CHECK ("state_version" > 0),
  CONSTRAINT "learning_assessments_lifecycle_ck" CHECK (
    ("state" = 'created' AND "started_at" IS NULL AND "completed_at" IS NULL)
    OR ("state" IN ('in_progress', 'checking') AND "started_at" IS NOT NULL AND "completed_at" IS NULL)
    OR ("state" = 'completed' AND "started_at" IS NOT NULL AND "completed_at" IS NOT NULL AND "outcome_snapshot" IS NOT NULL)
  ),
  CONSTRAINT "learning_assessments_post_class_round_ck" CHECK (
    "kind" = 'pre_class' OR "learning_round_id" IS NOT NULL
  ),
  CONSTRAINT "learning_assessments_round_fkey"
    FOREIGN KEY ("learning_round_id") REFERENCES "learning_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "learning_assessment_command_receipts" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "command_fingerprint" CHAR(64) NOT NULL,
  "assessment_id" INTEGER NOT NULL,
  "result_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learning_assessment_command_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_assessment_command_receipts_key_ck" CHECK (char_length("idempotency_key") > 0),
  CONSTRAINT "learning_assessment_command_receipts_fingerprint_ck" CHECK ("command_fingerprint" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "learning_assessment_command_receipts_snapshot_ck" CHECK (jsonb_typeof("result_snapshot") = 'object'),
  CONSTRAINT "learning_assessment_command_receipts_assessment_fkey"
    FOREIGN KEY ("assessment_id") REFERENCES "learning_assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "learning_assessments_assessment_ref_key" ON "learning_assessments"("assessment_ref");
CREATE UNIQUE INDEX "learning_assessments_learner_id_business_key_key"
  ON "learning_assessments"("learner_id", "business_key");
CREATE INDEX "learning_assessments_learner_id_state_updated_at_idx"
  ON "learning_assessments"("learner_id", "state", "updated_at");
CREATE INDEX "learning_assessments_learning_round_id_kind_idx"
  ON "learning_assessments"("learning_round_id", "kind");
CREATE INDEX "learning_assessments_learner_lesson_kind_completed_at_idx"
  ON "learning_assessments"("learner_id", "lesson_id", "kind", "completed_at");
CREATE UNIQUE INDEX "learning_assessment_receipts_learner_idempotency_key"
  ON "learning_assessment_command_receipts"("learner_id", "idempotency_key");
CREATE INDEX "learning_assessment_command_receipts_assessment_id_idx"
  ON "learning_assessment_command_receipts"("assessment_id");
