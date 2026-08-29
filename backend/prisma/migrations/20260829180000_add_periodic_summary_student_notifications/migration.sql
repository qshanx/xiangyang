-- Expand-only #141. Rows contain only a stable summary reference and student-safe inbox metadata.
CREATE TABLE "periodic_summary_student_notifications" (
  "id" SERIAL NOT NULL,
  "notification_ref" VARCHAR(100) NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "summary_ref" VARCHAR(100) NOT NULL,
  "type" VARCHAR(10) NOT NULL,
  "local_start" VARCHAR(10) NOT NULL,
  "local_end" VARCHAR(10) NOT NULL,
  "generated_at" TIMESTAMP(3) NOT NULL,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "periodic_summary_student_notifications_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "periodic_summary_student_notifications_notification_ref_key"
  ON "periodic_summary_student_notifications"("notification_ref");
CREATE UNIQUE INDEX "periodic_summary_student_notifications_summary_ref_key"
  ON "periodic_summary_student_notifications"("summary_ref");
CREATE INDEX "periodic_summary_student_notifications_learner_id_generated_at_notification_ref_idx"
  ON "periodic_summary_student_notifications"("learner_id", "generated_at", "notification_ref");
ALTER TABLE "periodic_summary_student_notifications"
  ADD CONSTRAINT "periodic_summary_student_notifications_learner_id_fkey"
  FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
