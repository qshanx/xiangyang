ALTER TABLE "photo_study_batches" ADD COLUMN "contract_version" INTEGER NOT NULL DEFAULT 1, ADD COLUMN "acquisition_status" VARCHAR(20) NOT NULL DEFAULT 'ended', ADD COLUMN "decision_revision" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "photo_study_candidates" ADD COLUMN "verification" JSONB;
