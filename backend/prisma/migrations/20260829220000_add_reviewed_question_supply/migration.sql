-- #31 expand-only reviewed QuestionSupply. Existing questions are deliberately
-- pending until an authorized reviewer verifies their immutable content hash.
ALTER TABLE "questions"
  ADD COLUMN "origin" VARCHAR(30) NOT NULL DEFAULT 'manual',
  ADD COLUMN "source_ref" VARCHAR(200),
  ADD COLUMN "source_label" VARCHAR(200),
  ADD COLUMN "review_status" VARCHAR(30) NOT NULL DEFAULT 'pending_review',
  ADD COLUMN "reviewed_by_id" INTEGER,
  ADD COLUMN "reviewed_at" TIMESTAMP(3),
  ADD COLUMN "review_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "content_hash" CHAR(64);

CREATE INDEX "questions_review_status_knowledge_point_id_chapter_id_difficulty_id_idx"
  ON "questions"("review_status", "knowledge_point_id", "chapter_id", "difficulty", "id");

CREATE TABLE "question_review_events" (
  "id" SERIAL NOT NULL,
  "question_id" INTEGER NOT NULL,
  "from_status" VARCHAR(30) NOT NULL,
  "to_status" VARCHAR(30) NOT NULL,
  "content_hash" CHAR(64) NOT NULL,
  "review_version" INTEGER NOT NULL,
  "admin_ref" VARCHAR(50) NOT NULL,
  "admin_id" INTEGER NOT NULL,
  "reason" VARCHAR(500),
  "idempotency_key" VARCHAR(160) NOT NULL,
  "command_hash" CHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_review_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "question_review_events_review_version_ck" CHECK ("review_version" > 0)
);
CREATE UNIQUE INDEX "question_review_events_admin_ref_idempotency_key_key" ON "question_review_events"("admin_ref", "idempotency_key");
CREATE INDEX "question_review_events_question_id_review_version_idx" ON "question_review_events"("question_id", "review_version");
ALTER TABLE "question_review_events" ADD CONSTRAINT "question_review_events_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "questions" ADD CONSTRAINT "questions_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "question_review_events" ADD CONSTRAINT "question_review_events_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "question_selection_decisions" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "business_key" VARCHAR(160) NOT NULL,
  "fingerprint" CHAR(64) NOT NULL,
  "selection_ref" VARCHAR(80) NOT NULL,
  "policy_version" VARCHAR(50) NOT NULL,
  "snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_selection_decisions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "question_selection_decisions_selection_ref_key" ON "question_selection_decisions"("selection_ref");
CREATE UNIQUE INDEX "question_selection_decisions_learner_id_business_key_key" ON "question_selection_decisions"("learner_id", "business_key");
CREATE INDEX "question_selection_decisions_learner_id_created_at_idx" ON "question_selection_decisions"("learner_id", "created_at");
ALTER TABLE "question_selection_decisions" ADD CONSTRAINT "question_selection_decisions_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
