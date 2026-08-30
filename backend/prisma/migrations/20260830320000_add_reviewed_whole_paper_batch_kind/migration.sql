-- #111 Phase-A: retain every existing micro_3 batch while reserving a sealed,
-- independently scoped whole-paper kind. No rows are backfilled beyond the
-- deterministic micro_3 default, and no child or OCR data is copied.
ALTER TABLE "paper_assessment_batches"
  ADD COLUMN "assessment_kind" VARCHAR(30) NOT NULL DEFAULT 'micro_3',
  ADD COLUMN "binding_ref" VARCHAR(200),
  ADD COLUMN "course_ref" VARCHAR(100),
  ALTER COLUMN "unit_ref" DROP NOT NULL;

ALTER TABLE "paper_assessment_batches"
  ADD CONSTRAINT "paper_assessment_batches_id_assessment_kind_key" UNIQUE ("id", "assessment_kind");

ALTER TABLE "paper_assessment_batches"
  DROP CONSTRAINT "paper_assessment_batches_scope_ck",
  ADD CONSTRAINT "paper_assessment_batches_kind_ck"
    CHECK ("assessment_kind" IN ('micro_3', 'reviewed_whole_paper')),
  ADD CONSTRAINT "paper_assessment_batches_scope_ck" CHECK (
    "class_ref" ~ '^class:[1-9][0-9]*$'
    AND "teaching_scope_ref" ~ '^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND (
      ("assessment_kind" = 'micro_3'
        AND "unit_ref" IS NOT NULL AND "unit_ref" ~ '^lesson:[1-9][0-9]*$'
        AND "binding_ref" IS NULL AND "course_ref" IS NULL)
      OR
      ("assessment_kind" = 'reviewed_whole_paper'
        AND "unit_ref" IS NULL
        AND "binding_ref" IS NOT NULL AND "binding_ref" ~ '^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND "binding_ref" = "teaching_scope_ref"
        AND "course_ref" IS NOT NULL AND "course_ref" ~ '^course:[1-9][0-9]*$')
    )
  );

ALTER TABLE "paper_assessment_batch_items"
  ADD COLUMN "assessment_kind" VARCHAR(30) NOT NULL DEFAULT 'micro_3',
  ADD COLUMN "whole_paper_child_ref" VARCHAR(120),
  DROP CONSTRAINT "paper_assessment_batch_items_batch_fkey",
  DROP CONSTRAINT "paper_assessment_batch_items_refs_ck",
  ADD CONSTRAINT "paper_assessment_batch_items_batch_fkey"
    FOREIGN KEY ("batch_id", "assessment_kind") REFERENCES "paper_assessment_batches"("id", "assessment_kind") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "paper_assessment_batch_items_kind_ck"
    CHECK ("assessment_kind" IN ('micro_3', 'reviewed_whole_paper')),
  ADD CONSTRAINT "paper_assessment_batch_items_refs_ck" CHECK (
    ("active_grant_ref" IS NULL OR "active_grant_ref" ~ '^paper-assessment-grant:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    AND ("attempt_ref" IS NULL OR "attempt_ref" ~ '^paper-assessment:[1-9][0-9]*$')
    AND ("whole_paper_child_ref" IS NULL OR "whole_paper_child_ref" ~ '^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    AND NOT ("attempt_ref" IS NOT NULL AND "whole_paper_child_ref" IS NOT NULL)
    AND (("assessment_kind" = 'micro_3' AND "whole_paper_child_ref" IS NULL)
      OR ("assessment_kind" = 'reviewed_whole_paper' AND "attempt_ref" IS NULL))
    AND ("asset_ref" IS NULL OR "active_grant_ref" IS NOT NULL)
    AND ("attempt_ref" IS NULL OR ("active_grant_ref" IS NOT NULL AND "asset_ref" IS NOT NULL))
    AND ("whole_paper_child_ref" IS NULL OR ("active_grant_ref" IS NOT NULL AND "asset_ref" IS NOT NULL))
    AND (
      ("orchestration_phase" = 'awaiting_grant' AND "active_grant_ref" IS NULL AND "asset_ref" IS NULL AND "attempt_ref" IS NULL AND "whole_paper_child_ref" IS NULL)
      OR ("orchestration_phase" = 'grant_issued' AND "active_grant_ref" IS NOT NULL AND "asset_ref" IS NULL AND "attempt_ref" IS NULL AND "whole_paper_child_ref" IS NULL)
      OR ("orchestration_phase" = 'asset_bound' AND "active_grant_ref" IS NOT NULL AND "asset_ref" IS NOT NULL AND "attempt_ref" IS NULL AND "whole_paper_child_ref" IS NULL)
      OR ("orchestration_phase" = 'attempt_linked' AND "active_grant_ref" IS NOT NULL AND "asset_ref" IS NOT NULL
        AND (("assessment_kind" = 'micro_3' AND "attempt_ref" IS NOT NULL AND "whole_paper_child_ref" IS NULL)
          OR ("assessment_kind" = 'reviewed_whole_paper' AND "attempt_ref" IS NULL AND "whole_paper_child_ref" IS NOT NULL)))
      OR "orchestration_phase" IN ('abandon_pending', 'abandoned', 'expiry_pending', 'expired')
    )
  );

CREATE UNIQUE INDEX "paper_assessment_batch_items_whole_paper_child_ref_key"
  ON "paper_assessment_batch_items"("whole_paper_child_ref");
