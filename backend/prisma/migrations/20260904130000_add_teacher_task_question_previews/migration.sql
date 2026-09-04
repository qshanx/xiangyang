ALTER TABLE "teacher_task_publications"
  ADD COLUMN "question_selection_ref" VARCHAR(80);

CREATE UNIQUE INDEX "teacher_task_publications_question_selection_ref_key"
  ON "teacher_task_publications"("question_selection_ref");

CREATE TABLE "teacher_task_question_previews" (
  "id" SERIAL NOT NULL,
  "preview_ref" VARCHAR(160) NOT NULL,
  "teacher_id" INTEGER NOT NULL,
  "class_id" INTEGER NOT NULL,
  "anchor_learner_id" INTEGER NOT NULL,
  "lesson_ref" VARCHAR(160) NOT NULL,
  "knowledge_point_ref" VARCHAR(160) NOT NULL,
  "question_selection_ref" VARCHAR(80) NOT NULL,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "request_fingerprint" CHAR(64) NOT NULL,
  "claimed_publication_id" INTEGER,
  "claimed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_question_previews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "teacher_task_question_previews_preview_ref_key"
  ON "teacher_task_question_previews"("preview_ref");
CREATE UNIQUE INDEX "teacher_task_question_previews_question_selection_ref_key"
  ON "teacher_task_question_previews"("question_selection_ref");
CREATE UNIQUE INDEX "teacher_task_question_previews_claimed_publication_id_key"
  ON "teacher_task_question_previews"("claimed_publication_id");
CREATE UNIQUE INDEX "teacher_task_question_previews_teacher_id_idempotency_key_key"
  ON "teacher_task_question_previews"("teacher_id", "idempotency_key");
CREATE INDEX "teacher_task_question_previews_teacher_id_class_id_created_at_idx"
  ON "teacher_task_question_previews"("teacher_id", "class_id", "created_at");

ALTER TABLE "teacher_task_question_previews"
  ADD CONSTRAINT "teacher_task_question_previews_teacher_id_fkey"
  FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "teacher_task_question_previews"
  ADD CONSTRAINT "teacher_task_question_previews_anchor_learner_id_fkey"
  FOREIGN KEY ("anchor_learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "teacher_task_question_previews"
  ADD CONSTRAINT "teacher_task_question_previews_claimed_publication_id_fkey"
  FOREIGN KEY ("claimed_publication_id") REFERENCES "teacher_task_publications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
