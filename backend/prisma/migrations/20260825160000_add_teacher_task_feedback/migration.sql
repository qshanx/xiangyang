CREATE TABLE "teacher_task_feedbacks" (
  "id" SERIAL NOT NULL,
  "teacher_id" INTEGER NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "daily_task_id" INTEGER NOT NULL,
  "publication_id" INTEGER NOT NULL,
  "message" TEXT NOT NULL,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "correlation_id" VARCHAR(100) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "teacher_task_feedbacks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_feedbacks_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "teacher_task_feedbacks_daily_task_id_fkey"
    FOREIGN KEY ("daily_task_id") REFERENCES "study_tasks_daily"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "teacher_task_feedbacks_publication_id_fkey"
    FOREIGN KEY ("publication_id") REFERENCES "teacher_task_publications"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "teacher_task_feedbacks_teacher_id_created_at_idx"
  ON "teacher_task_feedbacks"("teacher_id", "created_at");
CREATE INDEX "teacher_task_feedbacks_learner_id_created_at_idx"
  ON "teacher_task_feedbacks"("learner_id", "created_at");
CREATE INDEX "teacher_task_feedbacks_daily_task_id_created_at_idx"
  ON "teacher_task_feedbacks"("daily_task_id", "created_at");
