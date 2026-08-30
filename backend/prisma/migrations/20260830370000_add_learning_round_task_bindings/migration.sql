-- #77: persist the task-owned source fence on a LearningRound. Existing
-- self-lesson rows remain valid with all new columns NULL.
ALTER TABLE "learning_rounds"
  ADD COLUMN "task_ref" VARCHAR(80),
  ADD COLUMN "source_revision" VARCHAR(64),
  ADD COLUMN "cycle_ref" VARCHAR(80),
  ADD COLUMN "task_effect_receipt" JSONB;

ALTER TABLE "learning_rounds"
  DROP CONSTRAINT "learning_rounds_source_check",
  ADD CONSTRAINT "learning_rounds_source_check"
    CHECK ("source" IN ('self_lesson', 'teacher_task', 'spaced_retest_task')),
  ADD CONSTRAINT "learning_rounds_task_binding_check"
    CHECK (
      ("source" = 'self_lesson' AND "task_ref" IS NULL AND "source_revision" IS NULL AND "cycle_ref" IS NULL AND "task_effect_receipt" IS NULL)
      OR
      ("source" = 'teacher_task' AND "task_ref" ~ '^daily-task:[1-9][0-9]*$' AND "source_revision" ~ '^[a-f0-9]{64}$' AND "cycle_ref" IS NULL AND "task_effect_receipt" IS NULL)
      OR
      ("source" = 'spaced_retest_task' AND "task_ref" ~ '^daily-task:[1-9][0-9]*$' AND "source_revision" ~ '^[a-f0-9]{64}$' AND "cycle_ref" ~ '^learning-evidence:[1-9][0-9]*$')
    );

ALTER TABLE "learning_rounds"
  DROP CONSTRAINT "learning_rounds_phase_check",
  ADD CONSTRAINT "learning_rounds_phase_check"
    CHECK ("phase" IN ('explanation', 'micro_assessment', 'correction', 'variant_practice', 'teachback', 'spaced_retest_reteach', 'completed'));

CREATE UNIQUE INDEX "learning_rounds_learner_id_task_ref_key"
  ON "learning_rounds"("learner_id", "task_ref");

DROP INDEX "learning_rounds_learner_id_source_lesson_id_knowledge_point_id_key";
CREATE INDEX "learning_rounds_learner_id_source_lesson_id_knowledge_point_id_idx"
  ON "learning_rounds"("learner_id", "source", "lesson_id", "knowledge_point_id");
CREATE UNIQUE INDEX "learning_rounds_self_lesson_target_key"
  ON "learning_rounds"("learner_id", "lesson_id", "knowledge_point_id")
  WHERE "source" = 'self_lesson';
