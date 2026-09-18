-- Direction-level scheduling and fixed, resumable learning rounds.
CREATE TABLE "vocabulary_direction_states" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "entry_id" UUID NOT NULL,
  "direction" VARCHAR(32) NOT NULL,
  "state" VARCHAR(20) NOT NULL DEFAULT 'new',
  "correct_streak" INTEGER NOT NULL DEFAULT 0,
  "interval_days" INTEGER NOT NULL DEFAULT 0,
  "due_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paused_at" TIMESTAMP(3),
  "last_answered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vocabulary_direction_states_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_direction_states_learner_entry_direction_key" UNIQUE ("learner_id", "entry_id", "direction"),
  CONSTRAINT "vocabulary_direction_states_learner_entry_fkey" FOREIGN KEY ("learner_id", "entry_id") REFERENCES "vocabulary_learning_states"("learner_id", "entry_id") ON DELETE CASCADE,
  CONSTRAINT "vocabulary_direction_states_learner_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "vocabulary_direction_states_entry_fkey" FOREIGN KEY ("entry_id") REFERENCES "vocabulary_entries"("id") ON DELETE RESTRICT
);
CREATE INDEX "vocabulary_direction_states_learner_due_idx" ON "vocabulary_direction_states"("learner_id", "due_at", "paused_at");

-- Existing completed entries become due in both directions once, preserving
-- their legacy due date rather than silently claiming either direction stable.
INSERT INTO "vocabulary_direction_states" ("learner_id", "entry_id", "direction", "state", "correct_streak", "interval_days", "due_at", "paused_at", "last_answered_at", "created_at", "updated_at")
SELECT "learner_id", "entry_id", directions."direction", "state", "correct_streak", "interval_days", "due_at", "paused_at", "last_answered_at", "created_at", "updated_at"
FROM "vocabulary_learning_states"
CROSS JOIN (VALUES ('english_to_chinese'), ('chinese_to_english')) AS directions("direction")
ON CONFLICT ("learner_id", "entry_id", "direction") DO NOTHING;

CREATE TABLE "vocabulary_learning_rounds" (
  "id" UUID NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "grade" VARCHAR(50) NOT NULL,
  "edition" VARCHAR(100) NOT NULL,
  "volume" VARCHAR(50) NOT NULL,
  "unit_code" VARCHAR(100) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  CONSTRAINT "vocabulary_learning_rounds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_learning_rounds_learner_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE INDEX "vocabulary_learning_rounds_active_idx" ON "vocabulary_learning_rounds"("learner_id", "grade", "edition", "volume", "unit_code", "status");

CREATE TABLE "vocabulary_learning_round_tasks" (
  "id" UUID NOT NULL,
  "round_id" UUID NOT NULL,
  "entry_id" UUID NOT NULL,
  "direction" VARCHAR(32) NOT NULL,
  "kind" VARCHAR(20) NOT NULL DEFAULT 'new',
  "position" INTEGER NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "verdict" VARCHAR(20),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  CONSTRAINT "vocabulary_learning_round_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_learning_round_tasks_round_entry_direction_key" UNIQUE ("round_id", "entry_id", "direction"),
  CONSTRAINT "vocabulary_learning_round_tasks_round_position_key" UNIQUE ("round_id", "position"),
  CONSTRAINT "vocabulary_learning_round_tasks_round_fkey" FOREIGN KEY ("round_id") REFERENCES "vocabulary_learning_rounds"("id") ON DELETE CASCADE,
  CONSTRAINT "vocabulary_learning_round_tasks_entry_fkey" FOREIGN KEY ("entry_id") REFERENCES "vocabulary_entries"("id") ON DELETE RESTRICT
);
CREATE INDEX "vocabulary_learning_round_tasks_status_idx" ON "vocabulary_learning_round_tasks"("round_id", "status", "position");

-- A repeated submit from an unstable connection must return the original
-- judgement instead of creating a second attempt or rescheduling the word.
ALTER TABLE "vocabulary_attempts" ADD COLUMN "request_id" VARCHAR(100);
CREATE UNIQUE INDEX "vocabulary_attempts_learner_request_key" ON "vocabulary_attempts"("learner_id", "request_id");
