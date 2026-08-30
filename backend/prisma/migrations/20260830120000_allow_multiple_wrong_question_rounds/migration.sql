-- A resolved wrong question starts a fresh follow-up assessment. Keep history
-- while the existing active-round partial unique index still limits concurrency.
DROP INDEX "learning_rounds_learner_id_wrong_question_ref_key";
CREATE INDEX "learning_rounds_learner_id_wrong_question_ref_idx"
  ON "learning_rounds"("learner_id", "wrong_question_ref");
