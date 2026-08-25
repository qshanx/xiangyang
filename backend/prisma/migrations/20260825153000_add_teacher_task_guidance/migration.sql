ALTER TABLE "teacher_task_publications"
  ADD COLUMN "guidance" JSONB;

UPDATE "teacher_task_publications"
SET "guidance" = jsonb_build_object(
  'reason', '完成教师安排的学习任务',
  'estimatedMinutes', 20,
  'completionCriteria', '完成任务并提交学习结果',
  'nextStep', '完成后查看下一步学习建议'
)
WHERE "guidance" IS NULL;

ALTER TABLE "teacher_task_publications"
  ALTER COLUMN "guidance" SET NOT NULL;
