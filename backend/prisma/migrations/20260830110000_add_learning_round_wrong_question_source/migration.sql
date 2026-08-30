-- Wrong-question rounds retain their own stable source reference; task_ref remains task-only.
ALTER TABLE "learning_rounds" ADD COLUMN "wrong_question_ref" VARCHAR(80);

CREATE UNIQUE INDEX "learning_rounds_learner_id_wrong_question_ref_key"
  ON "learning_rounds"("learner_id", "wrong_question_ref");
