CREATE TABLE "paper_assessment_attempts" (
    "id" SERIAL NOT NULL,
    "operator_id" INTEGER NOT NULL,
    "operator_role" VARCHAR(20) NOT NULL,
    "learner_id" INTEGER NOT NULL,
    "lesson_id" INTEGER NOT NULL,
    "source" VARCHAR(40) NOT NULL,
    "authorization_scope" VARCHAR(40) NOT NULL,
    "upload_key" VARCHAR(200) NOT NULL,
    "upload_file_name" VARCHAR(500) NOT NULL,
    "upload_mime_type" VARCHAR(120) NOT NULL,
    "content_hash" CHAR(64) NOT NULL,
    "state" VARCHAR(30) NOT NULL,
    "ocr_candidates" JSONB NOT NULL DEFAULT '[]',
    "idempotency_key" VARCHAR(200) NOT NULL,
    "payload_hash" CHAR(64) NOT NULL,
    "confirmation_idempotency_key" VARCHAR(200),
    "confirmation_state" VARCHAR(20),
    "confirmed_by_ref" VARCHAR(50),
    "confirmation_payload_hash" CHAR(64),
    "confirmation_outcome" JSONB,
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "paper_assessment_attempts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "paper_assessment_attempts_upload_key_key" ON "paper_assessment_attempts"("upload_key");
CREATE UNIQUE INDEX "paper_assessment_attempts_operator_id_idempotency_key_key" ON "paper_assessment_attempts"("operator_id", "idempotency_key");
CREATE INDEX "paper_assessment_attempts_learner_id_created_at_idx" ON "paper_assessment_attempts"("learner_id", "created_at");
CREATE INDEX "paper_assessment_attempts_state_created_at_idx" ON "paper_assessment_attempts"("state", "created_at");

ALTER TABLE "paper_assessment_attempts" ADD CONSTRAINT "paper_assessment_attempts_operator_id_fkey" FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "paper_assessment_attempts" ADD CONSTRAINT "paper_assessment_attempts_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
