-- #111: permit scope must be sealed to the same batch kind as the aggregate.
-- Existing permits remain deterministic micro_3 permits during rolling deploy.
ALTER TABLE "teacher_paper_batch_permits"
  ADD COLUMN "assessment_kind" VARCHAR(30) NOT NULL DEFAULT 'micro_3',
  ADD COLUMN "binding_ref" VARCHAR(200),
  ADD COLUMN "course_ref" VARCHAR(100),
  ALTER COLUMN "unit_ref" DROP NOT NULL;

ALTER TABLE "teacher_paper_batch_permits"
  DROP CONSTRAINT "teacher_paper_batch_permits_scope_ck";

ALTER TABLE "teacher_paper_batch_permits"
  ADD CONSTRAINT "teacher_paper_batch_permits_kind_ck"
    CHECK ("assessment_kind" IN ('micro_3', 'reviewed_whole_paper')),
  ADD CONSTRAINT "teacher_paper_batch_permits_scope_ck" CHECK (
    ("assessment_kind" = 'micro_3'
      AND "unit_ref" IS NOT NULL AND "unit_ref" ~ '^lesson:[1-9][0-9]*$'
      AND "binding_ref" IS NULL AND "course_ref" IS NULL)
    OR
    ("assessment_kind" = 'reviewed_whole_paper'
      AND "unit_ref" IS NULL
      AND "binding_ref" IS NOT NULL
      AND "binding_ref" = "teaching_scope_ref"
      AND "course_ref" IS NOT NULL AND "course_ref" ~ '^course:[1-9][0-9]*$')
  );
