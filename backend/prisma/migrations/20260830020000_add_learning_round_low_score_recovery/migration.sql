-- #73: LearningRound owns the durable low-score correction/variant chain.
ALTER TABLE "learning_rounds"
  ADD COLUMN "pending_correction" JSONB,
  ADD COLUMN "pending_variant_practice" JSONB,
  ADD COLUMN "low_score_recovery" JSONB;

ALTER TABLE "learning_rounds"
  DROP CONSTRAINT "learning_rounds_phase_check",
  ADD CONSTRAINT "learning_rounds_phase_check"
    CHECK ("phase" IN ('explanation', 'micro_assessment', 'correction', 'variant_practice', 'teachback', 'completed'));
