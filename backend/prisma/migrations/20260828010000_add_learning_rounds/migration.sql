-- Additive only: AI learning round state and durable command receipts.
-- Rollback is feature-flag first; do not delete created rounds/receipts for diagnosis.
CREATE TABLE "learning_rounds" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "source" VARCHAR(30) NOT NULL,
  "lesson_id" INTEGER NOT NULL,
  "course_id" INTEGER NOT NULL,
  "knowledge_point_id" INTEGER NOT NULL,
  "goal_version" VARCHAR(64) NOT NULL,
  "state" VARCHAR(20) NOT NULL,
  "phase" VARCHAR(30) NOT NULL,
  "round_version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "learning_rounds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_rounds_source_check" CHECK ("source" = 'self_lesson'),
  CONSTRAINT "learning_rounds_state_check" CHECK ("state" IN ('active', 'paused', 'completed')),
  CONSTRAINT "learning_rounds_phase_check" CHECK ("phase" = 'explanation'),
  CONSTRAINT "learning_rounds_round_version_check" CHECK ("round_version" > 0),
  CONSTRAINT "learning_rounds_goal_version_check" CHECK ("goal_version" ~ '^[a-f0-9]{64}$')
);

CREATE TABLE "learning_round_command_receipts" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "round_id" INTEGER NOT NULL,
  "result_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learning_round_command_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_round_command_receipts_key_check" CHECK (char_length("idempotency_key") > 0),
  CONSTRAINT "learning_round_command_receipts_fingerprint_check" CHECK ("command_fingerprint" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "learning_round_command_receipts_snapshot_check" CHECK (jsonb_typeof("result_snapshot") = 'object' AND COALESCE(("result_snapshot" ->> 'roundRef') = ('learning-round:' || "round_id"::text), false)),
  CONSTRAINT "learning_round_command_receipts_round_id_fkey"
    FOREIGN KEY ("round_id") REFERENCES "learning_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "learning_rounds_learner_id_source_lesson_id_knowledge_point_id_key"
  ON "learning_rounds"("learner_id", "source", "lesson_id", "knowledge_point_id");
CREATE INDEX "learning_rounds_learner_id_state_idx" ON "learning_rounds"("learner_id", "state");
CREATE UNIQUE INDEX "learning_rounds_one_active_per_learner"
  ON "learning_rounds"("learner_id") WHERE "state" = 'active';
CREATE UNIQUE INDEX "learning_round_command_receipts_learner_id_idempotency_key_key"
  ON "learning_round_command_receipts"("learner_id", "idempotency_key");
CREATE INDEX "learning_round_command_receipts_round_id_idx" ON "learning_round_command_receipts"("round_id");
