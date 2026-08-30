CREATE TABLE "question_authoring_draft_receipts" (
    "id" SERIAL NOT NULL,
    "teacher_ref" VARCHAR(50) NOT NULL,
    "idempotency_key" VARCHAR(160) NOT NULL,
    "command_hash" CHAR(64) NOT NULL,
    "question_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_authoring_draft_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "question_authoring_draft_receipts_teacher_idempotency_key"
ON "question_authoring_draft_receipts"("teacher_ref", "idempotency_key");

CREATE INDEX "question_authoring_draft_receipts_question_id_idx"
ON "question_authoring_draft_receipts"("question_id");

ALTER TABLE "question_authoring_draft_receipts"
ADD CONSTRAINT "question_authoring_draft_receipts_question_id_fkey"
FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
