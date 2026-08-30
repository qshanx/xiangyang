CREATE TABLE "tutor_response_feedback_submit_receipts" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "answer_identity_id" INTEGER NOT NULL,
  "feedback_id" INTEGER NOT NULL,
  "feedback_public_id" UUID NOT NULL,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "request_fingerprint" CHAR(64) NOT NULL,
  "revision_public_id" UUID NOT NULL,
  "rating" VARCHAR(20) NOT NULL,
  "category" VARCHAR(40),
  "detail" VARCHAR(1000),
  "correction" VARCHAR(2000),
  "review_status" VARCHAR(20) NOT NULL,
  "state_version" INTEGER NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tutor_response_feedback_submit_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tutor_response_feedback_submit_receipts_state_version_check" CHECK ("state_version" >= 1),
  CONSTRAINT "tutor_response_feedback_submit_receipts_fingerprint_check" CHECK ("request_fingerprint" ~ '^[a-f0-9]{64}$')
);

CREATE UNIQUE INDEX "tutor_response_feedback_submit_receipts_learner_id_idempotency_key_key"
  ON "tutor_response_feedback_submit_receipts"("learner_id", "idempotency_key");

ALTER TABLE "tutor_response_feedback_submit_receipts"
  ADD CONSTRAINT "tutor_response_feedback_submit_receipts_learner_id_fkey"
  FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tutor_response_feedback_submit_receipts"
  ADD CONSTRAINT "tutor_response_feedback_submit_receipts_answer_identity_id_learner_id_fkey"
  FOREIGN KEY ("answer_identity_id", "learner_id") REFERENCES "tutor_answer_identities"("id", "learner_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tutor_response_feedback_submit_receipts"
  ADD CONSTRAINT "tutor_response_feedback_submit_receipts_feedback_id_fkey"
  FOREIGN KEY ("feedback_id") REFERENCES "tutor_response_feedbacks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
