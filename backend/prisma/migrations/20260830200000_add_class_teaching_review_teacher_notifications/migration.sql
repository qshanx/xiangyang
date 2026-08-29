-- Expand-only #113. This private inbox persists only immutable-review metadata.
CREATE TABLE "class_teaching_review_teacher_notifications" (
  "id" SERIAL NOT NULL,
  "notification_ref" VARCHAR(100) NOT NULL,
  "teacher_ref" VARCHAR(50) NOT NULL,
  "review_ref" VARCHAR(100) NOT NULL,
  "class_ref" VARCHAR(50) NOT NULL,
  "type" VARCHAR(10) NOT NULL,
  "local_start" VARCHAR(10) NOT NULL,
  "local_end" VARCHAR(10) NOT NULL,
  "timezone" VARCHAR(100) NOT NULL,
  "revision" INTEGER NOT NULL,
  "change_kind" VARCHAR(10) NOT NULL,
  "status" VARCHAR(10) NOT NULL DEFAULT 'unread',
  "generated_at" TIMESTAMP(3) NOT NULL,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "class_teaching_review_teacher_notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_teaching_review_teacher_notifications_revision_check" CHECK ("revision" > 0),
  CONSTRAINT "class_teaching_review_teacher_notifications_type_check" CHECK ("type" IN ('week', 'month')),
  CONSTRAINT "class_teaching_review_teacher_notifications_change_kind_check" CHECK ("change_kind" IN ('generated', 'revised')),
  CONSTRAINT "class_teaching_review_teacher_notifications_status_check" CHECK (
    ("status" = 'unread' AND "read_at" IS NULL)
    OR ("status" = 'read' AND "read_at" IS NOT NULL)
  )
);

CREATE UNIQUE INDEX "class_teaching_review_teacher_notifications_notification_ref_key"
  ON "class_teaching_review_teacher_notifications"("notification_ref");
CREATE UNIQUE INDEX "class_teaching_review_teacher_notifications_teacher_ref_review_ref_key"
  ON "class_teaching_review_teacher_notifications"("teacher_ref", "review_ref");
CREATE INDEX "class_teaching_review_teacher_notifications_teacher_ref_status_generated_at_notification_ref_idx"
  ON "class_teaching_review_teacher_notifications"("teacher_ref", "status", "generated_at", "notification_ref");
