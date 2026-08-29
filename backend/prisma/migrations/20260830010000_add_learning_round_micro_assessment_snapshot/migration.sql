-- #73: LearningRound owns an immutable three-question snapshot and an in-flight
-- claim. Existing explanation-only rounds remain readable until re-started.
ALTER TABLE "learning_rounds"
  ADD COLUMN "micro_assessment_selection_ref" VARCHAR(80),
  ADD COLUMN "micro_assessment_snapshot" JSONB,
  ADD COLUMN "pending_micro_assessment" JSONB,
  ADD COLUMN "pending_teachback" JSONB;

ALTER TABLE "learning_rounds"
  DROP CONSTRAINT "learning_rounds_phase_check",
  ADD CONSTRAINT "learning_rounds_phase_check"
    CHECK ("phase" IN ('explanation', 'micro_assessment', 'teachback', 'completed'));
