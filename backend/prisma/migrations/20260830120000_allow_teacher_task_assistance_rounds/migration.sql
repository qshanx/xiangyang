-- The sealed teacher_task round has no knowledge-point target. Existing
-- knowledge-point rows retain all three bindings unchanged.
ALTER TABLE "learning_rounds"
  ALTER COLUMN "lesson_id" DROP NOT NULL,
  ALTER COLUMN "course_id" DROP NOT NULL,
  ALTER COLUMN "knowledge_point_id" DROP NOT NULL;
