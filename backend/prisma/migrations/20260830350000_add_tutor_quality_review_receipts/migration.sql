ALTER TABLE "tutor_response_feedbacks"
  ADD COLUMN "reviewed_by_id" INTEGER,
  ADD COLUMN "review_decision" VARCHAR(20),
  ADD COLUMN "reviewed_at" TIMESTAMP(3),
  ADD CONSTRAINT "tutor_response_feedbacks_review_decision_check"
    CHECK (
      ("review_status" = 'pending' AND "reviewed_by_id" IS NULL AND "review_decision" IS NULL AND "reviewed_at" IS NULL)
      OR
      ("review_status" = 'accepted' AND "reviewed_by_id" IS NOT NULL AND "review_decision" = 'accepted' AND "reviewed_at" IS NOT NULL)
      OR
      ("review_status" = 'dismissed' AND "reviewed_by_id" IS NOT NULL AND "review_decision" = 'dismissed' AND "reviewed_at" IS NOT NULL)
      OR
      ("review_status" = 'not_required' AND "reviewed_by_id" IS NULL AND "review_decision" IS NULL AND "reviewed_at" IS NULL)
    );

ALTER TABLE "tutor_response_feedbacks"
  ADD CONSTRAINT "tutor_response_feedbacks_reviewed_by_id_fkey"
  FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tutor_response_feedback_review_receipts" (
  "id" SERIAL NOT NULL,
  "reviewer_id" INTEGER NOT NULL,
  "feedback_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "request_fingerprint" CHAR(64) NOT NULL,
  "revision_public_id" UUID NOT NULL,
  "decision" VARCHAR(20) NOT NULL,
  "review_status" VARCHAR(20) NOT NULL,
  "state_version" INTEGER NOT NULL,
  "reviewed_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tutor_response_feedback_review_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tutor_response_feedback_review_receipts_decision_check"
    CHECK (("decision" = 'accepted' AND "review_status" = 'ACCEPTED') OR ("decision" = 'dismissed' AND "review_status" = 'DISMISSED')),
  CONSTRAINT "tutor_response_feedback_review_receipts_state_version_check" CHECK ("state_version" >= 2),
  CONSTRAINT "tutor_response_feedback_review_receipts_request_fingerprint_check" CHECK ("request_fingerprint" ~ '^[a-f0-9]{64}$')
);

CREATE UNIQUE INDEX "tutor_response_feedback_review_receipts_feedback_id_key"
  ON "tutor_response_feedback_review_receipts"("feedback_id");
CREATE UNIQUE INDEX "tutor_response_feedback_review_receipts_reviewer_id_idempotency_key_key"
  ON "tutor_response_feedback_review_receipts"("reviewer_id", "idempotency_key");

ALTER TABLE "tutor_response_feedback_review_receipts"
  ADD CONSTRAINT "tutor_response_feedback_review_receipts_reviewer_id_fkey"
  FOREIGN KEY ("reviewer_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tutor_response_feedback_review_receipts"
  ADD CONSTRAINT "tutor_response_feedback_review_receipts_feedback_id_fkey"
  FOREIGN KEY ("feedback_id") REFERENCES "tutor_response_feedbacks"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
