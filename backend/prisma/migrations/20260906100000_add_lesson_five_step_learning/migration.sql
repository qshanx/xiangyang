-- Expand-only foundation for the required five-step lesson flow.
-- Existing clients ignore these new tables. Rollback application code first;
-- retain progress rows so completed learning history is never discarded.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE "lesson_five_step_learnings" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "course_id" INTEGER NOT NULL,
  "lesson_id" INTEGER NOT NULL,
  "attempt" INTEGER NOT NULL DEFAULT 1,
  "state" VARCHAR(20) NOT NULL DEFAULT 'active',
  "current_step" INTEGER NOT NULL DEFAULT 1,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "last_transition_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "lesson_five_step_learnings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lesson_five_step_learnings_state_check" CHECK ("state" IN ('active', 'completed')),
  CONSTRAINT "lesson_five_step_learnings_current_step_check" CHECK ("current_step" BETWEEN 1 AND 5),
  CONSTRAINT "lesson_five_step_learnings_attempt_check" CHECK ("attempt" >= 1),
  CONSTRAINT "lesson_five_step_learnings_completed_state_check"
    CHECK (("state" = 'active' AND "completed_at" IS NULL) OR ("state" = 'completed' AND "completed_at" IS NOT NULL))
);

CREATE UNIQUE INDEX "lesson_five_step_learnings_learner_course_lesson_attempt_key"
  ON "lesson_five_step_learnings"("learner_id", "course_id", "lesson_id", "attempt");
CREATE INDEX "lesson_five_step_learnings_learner_state_updated_at_idx"
  ON "lesson_five_step_learnings"("learner_id", "state", "updated_at");
CREATE INDEX "lesson_five_step_learnings_course_lesson_state_idx"
  ON "lesson_five_step_learnings"("course_id", "lesson_id", "state");

ALTER TABLE "lesson_five_step_learnings"
  ADD CONSTRAINT "lesson_five_step_learnings_learner_id_fkey"
  FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "lesson_five_step_learnings_course_id_fkey"
  FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "lesson_five_step_learnings_lesson_id_fkey"
  FOREIGN KEY ("lesson_id") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "lesson_five_step_learning_events" (
  "id" SERIAL NOT NULL,
  "lesson_five_step_learning_id" INTEGER NOT NULL,
  "revision" INTEGER NOT NULL,
  "step" INTEGER NOT NULL,
  "transition" VARCHAR(30) NOT NULL,
  "assessment_ref" VARCHAR(100),
  "summary" JSONB,
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "lesson_five_step_learning_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lesson_five_step_learning_events_step_check" CHECK ("step" BETWEEN 1 AND 5),
  CONSTRAINT "lesson_five_step_learning_events_transition_check"
    CHECK ("transition" IN ('entered', 'completed', 'not_applicable', 'relations_snapshot', 'relation_attempt')),
  CONSTRAINT "lesson_five_step_learning_events_revision_check" CHECK ("revision" >= 1)
);

CREATE UNIQUE INDEX "lesson_five_step_learning_events_learning_revision_key"
  ON "lesson_five_step_learning_events"("lesson_five_step_learning_id", "revision");
CREATE INDEX "lesson_five_step_learning_events_learning_step_occurred_at_idx"
  ON "lesson_five_step_learning_events"("lesson_five_step_learning_id", "step", "occurred_at");

ALTER TABLE "lesson_five_step_learning_events"
  ADD CONSTRAINT "lesson_five_step_learning_events_learning_id_fkey"
  FOREIGN KEY ("lesson_five_step_learning_id") REFERENCES "lesson_five_step_learnings"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
