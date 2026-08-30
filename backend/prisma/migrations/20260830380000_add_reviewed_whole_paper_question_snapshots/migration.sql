-- Additive #110 immutable whole-paper item inputs and QuestionSupply snapshot
-- bindings. Existing manual score-only rows remain valid with all fields NULL.
ALTER TABLE "reviewed_whole_paper_items"
  ADD COLUMN "question_text" TEXT,
  ADD COLUMN "student_answer" TEXT,
  ADD COLUMN "question_ref" VARCHAR(100),
  ADD COLUMN "answer_rule_hash" CHAR(64),
  ADD COLUMN "answer_is_correct" BOOLEAN;

ALTER TABLE "reviewed_whole_paper_items"
  ADD CONSTRAINT "reviewed_whole_paper_items_question_snapshot_all_or_none"
  CHECK (
    ("question_ref" IS NULL AND "question_snapshot_ref" IS NULL AND "question_snapshot_version" IS NULL
      AND "question_snapshot_hash" IS NULL AND "answer_rule_hash" IS NULL AND "lesson_ref" IS NULL
      AND "knowledge_point_ref" IS NULL AND "answer_is_correct" IS NULL)
    OR
    ("question_ref" IS NOT NULL AND "question_snapshot_ref" IS NOT NULL AND "question_snapshot_version" IS NOT NULL
      AND "question_snapshot_hash" IS NOT NULL AND "answer_rule_hash" IS NOT NULL AND "lesson_ref" IS NOT NULL
      AND "knowledge_point_ref" IS NOT NULL AND "answer_is_correct" IS NOT NULL)
  );
