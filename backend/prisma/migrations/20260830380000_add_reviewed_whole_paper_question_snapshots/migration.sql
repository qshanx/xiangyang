-- Additive #110 immutable whole-paper item inputs and QuestionSupply snapshot
-- bindings. Existing legal snapshot rows predate question_ref/answer-rule
-- material, which cannot be safely invented. Keep them as explicitly legacy
-- rows (all three new columns NULL); new writes are all-or-none.
ALTER TABLE "reviewed_whole_paper_items"
  ADD COLUMN "question_text" TEXT,
  ADD COLUMN "student_answer" TEXT,
  ADD COLUMN "question_ref" VARCHAR(100),
  ADD COLUMN "answer_rule_hash" CHAR(64),
  ADD COLUMN "answer_is_correct" BOOLEAN;

ALTER TABLE "reviewed_whole_paper_items"
  ADD CONSTRAINT "reviewed_whole_paper_items_question_snapshot_all_or_none"
  CHECK (
    -- NULL new fields retain a pre-#110 score-only or legacy snapshot row.
    ("question_ref" IS NULL AND "answer_rule_hash" IS NULL AND "answer_is_correct" IS NULL)
    OR
    ("question_ref" IS NOT NULL AND "question_snapshot_ref" IS NOT NULL AND "question_snapshot_version" IS NOT NULL
      AND "question_snapshot_hash" IS NOT NULL AND "answer_rule_hash" IS NOT NULL AND "lesson_ref" IS NOT NULL
      AND "knowledge_point_ref" IS NOT NULL AND "answer_is_correct" IS NOT NULL)
  );
