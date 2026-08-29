-- Additive scope snapshot for teacher-collected paper intakes. Existing attempts remain readable as legacy rows.
ALTER TABLE "paper_assessment_attempts" ADD COLUMN "teacher_scope" JSONB;
