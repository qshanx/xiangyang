-- #93 foundation only. The batch aggregate owns immutable teacher scope/member
-- mappings and orchestration phases; it does not own OCR, answers, or outcomes.
CREATE TABLE "paper_assessment_batches" (
  "id" SERIAL NOT NULL,
  "batch_ref" VARCHAR(100) NOT NULL,
  "operator_ref" VARCHAR(80) NOT NULL,
  "privacy_owner_ref" VARCHAR(100) NOT NULL,
  "class_ref" VARCHAR(100) NOT NULL,
  "unit_ref" VARCHAR(100) NOT NULL,
  "teaching_scope_ref" VARCHAR(200) NOT NULL,
  "business_key" VARCHAR(160) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "item_count" INTEGER NOT NULL,
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "paper_assessment_batches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "paper_assessment_batches_ref_ck" CHECK ("batch_ref" ~ '^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  CONSTRAINT "paper_assessment_batches_operator_ck" CHECK ("operator_ref" ~ '^teacher:[1-9][0-9]*$'),
  CONSTRAINT "paper_assessment_batches_privacy_owner_ck" CHECK ("privacy_owner_ref" = "operator_ref"),
  CONSTRAINT "paper_assessment_batches_scope_ck" CHECK ("class_ref" ~ '^class:[1-9][0-9]*$' AND "unit_ref" ~ '^lesson:[1-9][0-9]*$' AND "teaching_scope_ref" ~ '^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  CONSTRAINT "paper_assessment_batches_business_key_ck" CHECK ("business_key" ~ '^[a-z][a-z0-9:_-]{0,159}$'),
  CONSTRAINT "paper_assessment_batches_version_ck" CHECK ("state_version" > 0 AND "item_count" BETWEEN 2 AND 60),
  CONSTRAINT "paper_assessment_batches_expiry_ck" CHECK ("expires_at" IS NULL OR "expires_at" > "created_at")
);
ALTER TABLE "paper_assessment_batches" ADD CONSTRAINT "paper_assessment_batches_id_privacy_owner_key" UNIQUE ("id", "privacy_owner_ref");

CREATE TABLE "paper_assessment_batch_items" (
  "id" SERIAL NOT NULL,
  "batch_id" INTEGER NOT NULL,
  "item_ref" VARCHAR(120) NOT NULL,
  "learner_ref" VARCHAR(100) NOT NULL,
  "ordinal" INTEGER NOT NULL,
  "orchestration_phase" VARCHAR(30) NOT NULL,
  "item_version" INTEGER NOT NULL DEFAULT 1,
  "active_grant_ref" VARCHAR(120),
  "asset_ref" UUID,
  "attempt_ref" VARCHAR(120),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "paper_assessment_batch_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "paper_assessment_batch_items_batch_fkey" FOREIGN KEY ("batch_id") REFERENCES "paper_assessment_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "paper_assessment_batch_items_ref_ck" CHECK ("item_ref" ~ '^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  CONSTRAINT "paper_assessment_batch_items_learner_ck" CHECK ("learner_ref" ~ '^student:[1-9][0-9]*$'),
  CONSTRAINT "paper_assessment_batch_items_ordinal_ck" CHECK ("ordinal" BETWEEN 1 AND 60),
  CONSTRAINT "paper_assessment_batch_items_phase_ck" CHECK ("orchestration_phase" IN ('awaiting_grant', 'grant_issued', 'asset_bound', 'attempt_linked', 'abandon_pending', 'abandoned', 'expiry_pending', 'expired')),
  CONSTRAINT "paper_assessment_batch_items_version_ck" CHECK ("item_version" > 0),
  CONSTRAINT "paper_assessment_batch_items_refs_ck" CHECK (
    ("active_grant_ref" IS NULL OR "active_grant_ref" ~ '^paper-assessment-grant:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    AND ("attempt_ref" IS NULL OR "attempt_ref" ~ '^paper-assessment:[1-9][0-9]*$')
    AND ("asset_ref" IS NULL OR "active_grant_ref" IS NOT NULL)
    AND ("attempt_ref" IS NULL OR ("active_grant_ref" IS NOT NULL AND "asset_ref" IS NOT NULL))
    AND (
      ("orchestration_phase" = 'awaiting_grant' AND "active_grant_ref" IS NULL AND "asset_ref" IS NULL AND "attempt_ref" IS NULL)
      OR ("orchestration_phase" = 'grant_issued' AND "active_grant_ref" IS NOT NULL AND "asset_ref" IS NULL AND "attempt_ref" IS NULL)
      OR ("orchestration_phase" = 'asset_bound' AND "active_grant_ref" IS NOT NULL AND "asset_ref" IS NOT NULL AND "attempt_ref" IS NULL)
      OR ("orchestration_phase" = 'attempt_linked' AND "active_grant_ref" IS NOT NULL AND "asset_ref" IS NOT NULL AND "attempt_ref" IS NOT NULL)
      OR "orchestration_phase" IN ('abandon_pending', 'abandoned', 'expiry_pending', 'expired')
    )
  )
);
CREATE UNIQUE INDEX "paper_assessment_batches_batch_ref_key" ON "paper_assessment_batches"("batch_ref");
CREATE UNIQUE INDEX "paper_assessment_batches_business_key_key" ON "paper_assessment_batches"("business_key");
CREATE INDEX "paper_assessment_batches_operator_updated_idx" ON "paper_assessment_batches"("operator_ref", "updated_at");
CREATE INDEX "paper_assessment_batches_expiry_id_idx" ON "paper_assessment_batches"("expires_at", "id");
CREATE UNIQUE INDEX "paper_assessment_batch_items_item_ref_key" ON "paper_assessment_batch_items"("item_ref");
CREATE UNIQUE INDEX "paper_assessment_batch_items_active_grant_ref_key" ON "paper_assessment_batch_items"("active_grant_ref");
CREATE UNIQUE INDEX "paper_assessment_batch_items_asset_ref_key" ON "paper_assessment_batch_items"("asset_ref");
CREATE UNIQUE INDEX "paper_assessment_batch_items_batch_learner_key" ON "paper_assessment_batch_items"("batch_id", "learner_ref");
CREATE UNIQUE INDEX "paper_assessment_batch_items_batch_ordinal_key" ON "paper_assessment_batch_items"("batch_id", "ordinal");
CREATE UNIQUE INDEX "paper_assessment_batch_items_attempt_ref_key" ON "paper_assessment_batch_items"("attempt_ref");
CREATE INDEX "paper_assessment_batch_items_batch_phase_ordinal_idx" ON "paper_assessment_batch_items"("batch_id", "orchestration_phase", "ordinal");
