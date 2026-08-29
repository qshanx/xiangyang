CREATE TABLE "collaboration_reminders" (
  "id" SERIAL NOT NULL,
  "sender_id" INTEGER NOT NULL,
  "sender_kind" VARCHAR(20) NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "daily_task_id" INTEGER NOT NULL,
  "task_type" VARCHAR(20) NOT NULL,
  "safe_task_title" VARCHAR(100) NOT NULL,
  "reminder_type" VARCHAR(20) NOT NULL,
  "body" VARCHAR(300) NOT NULL,
  "sent_at" TIMESTAMP(3) NOT NULL,
  "receipt" VARCHAR(30),
  "replied_at" TIMESTAMP(3),
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "idempotency_key" VARCHAR(120) NOT NULL,
  "command_fingerprint" CHAR(64) NOT NULL,
  "reply_idempotency_key" VARCHAR(120),
  "reply_fingerprint" CHAR(64),
  CONSTRAINT "collaboration_reminders_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "collaboration_reminders_sender_kind_sender_id_idempotency_key_key" ON "collaboration_reminders"("sender_kind", "sender_id", "idempotency_key");
CREATE INDEX "collaboration_reminders_learner_id_sent_at_id_idx" ON "collaboration_reminders"("learner_id", "sent_at", "id");
CREATE INDEX "collaboration_reminders_sender_id_learner_id_sent_at_id_idx" ON "collaboration_reminders"("sender_id", "learner_id", "sent_at", "id");
CREATE INDEX "collaboration_reminders_sender_kind_sender_id_learner_id_sent_at_id_idx" ON "collaboration_reminders"("sender_kind", "sender_id", "learner_id", "sent_at", "id");
ALTER TABLE "collaboration_reminders" ADD CONSTRAINT "collaboration_reminders_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "collaboration_reminders" ADD CONSTRAINT "collaboration_reminders_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "collaboration_reminders" ADD CONSTRAINT "collaboration_reminders_daily_task_id_fkey" FOREIGN KEY ("daily_task_id") REFERENCES "study_tasks_daily"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
