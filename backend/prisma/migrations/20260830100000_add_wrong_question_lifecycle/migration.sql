-- Stage A only: columns stay nullable; this migration intentionally does not backfill legacy rows.
-- Legacy rows remain lifecycle-unknown until a later evidence-backed initializer is deployed.
ALTER TABLE "wrong_questions"
  ADD COLUMN "correction_status" VARCHAR(20),
  ADD COLUMN "state_version" INTEGER,
  ADD COLUMN "error_occurrence_count" INTEGER,
  ADD COLUMN "last_occurred_at" TIMESTAMP(3),
  ADD COLUMN "resolved_at" TIMESTAMP(3),
  ADD COLUMN "source_version" CHAR(64),
  ADD COLUMN "source_context_ref" VARCHAR(120),
  ADD COLUMN "source_content_version" CHAR(64),
  ADD CONSTRAINT "wrong_questions_correction_status_check" CHECK ("correction_status" IS NULL OR "correction_status" IN ('pending', 'resolved')),
  ADD CONSTRAINT "wrong_questions_state_version_check" CHECK ("state_version" IS NULL OR "state_version" >= 1),
  ADD CONSTRAINT "wrong_questions_error_occurrence_count_check" CHECK ("error_occurrence_count" >= 1);

CREATE INDEX "wrong_questions_user_id_correction_status_last_occurred_at_idx"
  ON "wrong_questions"("user_id", "correction_status", "last_occurred_at");

CREATE TABLE "wrong_question_lifecycle_receipts" (
  "id" SERIAL NOT NULL,
  "wrong_question_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "input_hash" CHAR(64) NOT NULL,
  "result_status" VARCHAR(20) NOT NULL,
  "result_state_version" INTEGER NOT NULL,
  "result_error_occurrence_count" INTEGER NOT NULL,
  "result_last_occurred_at" TIMESTAMP(3) NOT NULL,
  "review_ref" CHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wrong_question_lifecycle_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "wrong_question_lifecycle_receipts_wrong_question_id_idempotency_key_key"
  ON "wrong_question_lifecycle_receipts"("wrong_question_id", "idempotency_key");

ALTER TABLE "wrong_question_lifecycle_receipts"
  ADD CONSTRAINT "wrong_question_lifecycle_receipts_wrong_question_id_fkey"
  FOREIGN KEY ("wrong_question_id") REFERENCES "wrong_questions"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "wrong_question_book_revisions" (
  "user_id" INTEGER NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "wrong_question_book_revisions_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "wrong_question_book_revisions"
  ADD CONSTRAINT "wrong_question_book_revisions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
