CREATE TABLE "vocabulary_learning_states" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "entry_id" UUID NOT NULL,
  "state" VARCHAR(20) NOT NULL DEFAULT 'new',
  "first_direction_done" BOOLEAN NOT NULL DEFAULT false,
  "reverse_direction_done" BOOLEAN NOT NULL DEFAULT false,
  "correct_streak" INTEGER NOT NULL DEFAULT 0,
  "interval_days" INTEGER NOT NULL DEFAULT 0,
  "due_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paused_at" TIMESTAMP(3),
  "last_answered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vocabulary_learning_states_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_learning_states_learner_id_entry_id_key" UNIQUE ("learner_id", "entry_id"),
  CONSTRAINT "vocabulary_learning_states_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "vocabulary_learning_states_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "vocabulary_entries"("id") ON DELETE RESTRICT
);
CREATE INDEX "vocabulary_learning_states_learner_due_idx" ON "vocabulary_learning_states"("learner_id", "due_at", "paused_at");

CREATE TABLE "vocabulary_attempts" (
  "id" SERIAL NOT NULL, "learner_id" INTEGER NOT NULL, "entry_id" UUID NOT NULL, "learning_state_id" INTEGER NOT NULL,
  "direction" VARCHAR(20) NOT NULL, "answer" TEXT NOT NULL, "verdict" VARCHAR(20) NOT NULL, "judge_source" VARCHAR(30) NOT NULL, "is_retry" BOOLEAN NOT NULL DEFAULT false, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vocabulary_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_attempts_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "vocabulary_attempts_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "vocabulary_entries"("id") ON DELETE RESTRICT,
  CONSTRAINT "vocabulary_attempts_learning_state_id_fkey" FOREIGN KEY ("learning_state_id") REFERENCES "vocabulary_learning_states"("id") ON DELETE CASCADE
);
CREATE INDEX "vocabulary_attempts_learner_created_idx" ON "vocabulary_attempts"("learner_id", "created_at");
CREATE INDEX "vocabulary_attempts_entry_created_idx" ON "vocabulary_attempts"("entry_id", "created_at");

CREATE TABLE "vocabulary_audio_feedbacks" (
  "id" SERIAL NOT NULL, "learner_id" INTEGER NOT NULL, "entry_id" UUID NOT NULL, "rating" VARCHAR(20) NOT NULL, "reason" VARCHAR(40), "detail" VARCHAR(500), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vocabulary_audio_feedbacks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_audio_feedbacks_learner_id_entry_id_key" UNIQUE ("learner_id", "entry_id"),
  CONSTRAINT "vocabulary_audio_feedbacks_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "vocabulary_audio_feedbacks_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "vocabulary_entries"("id") ON DELETE RESTRICT
);
CREATE INDEX "vocabulary_audio_feedbacks_entry_rating_created_idx" ON "vocabulary_audio_feedbacks"("entry_id", "rating", "created_at");
