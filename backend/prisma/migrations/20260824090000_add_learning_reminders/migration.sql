CREATE TABLE "learning_reminders" (
  "id" SERIAL NOT NULL,
  "parent_id" INTEGER NOT NULL,
  "child_id" INTEGER NOT NULL,
  "daily_task_id" INTEGER NOT NULL,
  "shortcut" VARCHAR(30) NOT NULL,
  "message" VARCHAR(100),
  "status" VARCHAR(20) NOT NULL DEFAULT 'sent',
  "reply" VARCHAR(30),
  "idempotency_key" VARCHAR(100) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "correlation_id" VARCHAR(100) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "reply_idempotency_key" VARCHAR(100),
  "reply_command_fingerprint" VARCHAR(64),
  "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "read_at" TIMESTAMP(3),
  "replied_at" TIMESTAMP(3),
  CONSTRAINT "learning_reminders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "learning_reminders_daily_task_id_key" ON "learning_reminders"("daily_task_id");
CREATE UNIQUE INDEX "learning_reminders_idempotency_key_key" ON "learning_reminders"("idempotency_key");
CREATE UNIQUE INDEX "learning_reminders_reply_idempotency_key_key" ON "learning_reminders"("reply_idempotency_key");
CREATE INDEX "learning_reminders_parent_id_sent_at_idx" ON "learning_reminders"("parent_id", "sent_at");
CREATE INDEX "learning_reminders_child_id_sent_at_idx" ON "learning_reminders"("child_id", "sent_at");

ALTER TABLE "learning_reminders"
  ADD CONSTRAINT "learning_reminders_parent_id_fkey"
  FOREIGN KEY ("parent_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_reminders"
  ADD CONSTRAINT "learning_reminders_child_id_fkey"
  FOREIGN KEY ("child_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_reminders"
  ADD CONSTRAINT "learning_reminders_daily_task_id_fkey"
  FOREIGN KEY ("daily_task_id") REFERENCES "study_tasks_daily"("id") ON DELETE CASCADE ON UPDATE CASCADE;
