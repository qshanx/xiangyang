ALTER TABLE "vocabulary_learning_rounds"
  ALTER COLUMN "daily_new_word_quota" SET DEFAULT 5;

CREATE TABLE "vocabulary_study_sessions" (
    "id" UUID NOT NULL,
    "learner_id" INTEGER NOT NULL,
    "round_id" UUID NOT NULL,
    "local_date" VARCHAR(10) NOT NULL,
    "time_zone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Shanghai',
    "status" VARCHAR(20) NOT NULL DEFAULT 'active',
    "end_reason" VARCHAR(20),
    "new_word_quota" INTEGER NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_activity_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vocabulary_study_sessions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "vocabulary_study_sessions_learner_day_idx"
ON "vocabulary_study_sessions"("learner_id", "local_date");

CREATE INDEX "vocabulary_study_sessions_learner_active_idx"
ON "vocabulary_study_sessions"("learner_id", "status", "last_activity_at");

ALTER TABLE "vocabulary_study_sessions"
ADD CONSTRAINT "vocabulary_study_sessions_learner_id_fkey"
FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "vocabulary_study_sessions"
ADD CONSTRAINT "vocabulary_study_sessions_round_id_fkey"
FOREIGN KEY ("round_id") REFERENCES "vocabulary_learning_rounds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
