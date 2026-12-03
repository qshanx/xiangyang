ALTER TABLE "public"."wrong_question_reviews"
  ADD COLUMN "submitted_answer" TEXT,
  ADD COLUMN "reflection_feedback" JSONB;

CREATE INDEX "wrong_question_reviews_user_id_created_at_idx"
    ON "public"."wrong_question_reviews"("user_id", "created_at");
