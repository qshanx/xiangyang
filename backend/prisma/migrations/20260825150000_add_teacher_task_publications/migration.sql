CREATE TABLE "teacher_task_publications" (
  "id" SERIAL NOT NULL,
  "teacher_id" INTEGER NOT NULL,
  "class_id" INTEGER NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "task_type" VARCHAR(20) NOT NULL,
  "scheduled_for" TIMESTAMP(3) NOT NULL,
  "due_at" TIMESTAMP(3),
  "content_scope" JSONB,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "correlation_id" VARCHAR(100) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_publications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_publications_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "teacher_task_publications_teacher_id_fkey"
    FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_task_publications_class_id_fkey"
    FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "teacher_task_publications_teacher_id_class_id_scheduled_for_idx"
  ON "teacher_task_publications"("teacher_id", "class_id", "scheduled_for");
CREATE INDEX "teacher_task_publications_class_id_scheduled_for_idx"
  ON "teacher_task_publications"("class_id", "scheduled_for");
