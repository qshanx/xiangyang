-- #110 foundation only. The whole-paper aggregate remains feature-off until
-- LearningAsset, teacher scope and reviewed QuestionSupply can be resolved by
-- their real owners. Existing three-question paper_assessment_attempts stay untouched.
CREATE TABLE "reviewed_whole_paper_attempts" (
  "id" SERIAL NOT NULL,
  "attempt_ref" VARCHAR(100) NOT NULL,
  "operator_ref" VARCHAR(80) NOT NULL,
  "privacy_owner_ref" VARCHAR(100) NOT NULL,
  "learner_ref" VARCHAR(100) NOT NULL,
  "class_ref" VARCHAR(100) NOT NULL,
  "binding_ref" VARCHAR(200) NOT NULL,
  "course_ref" VARCHAR(100) NOT NULL,
  "asset_ref" UUID NOT NULL,
  "asset_content_hash" CHAR(64) NOT NULL,
  "state" VARCHAR(30) NOT NULL,
  "attempt_version" INTEGER NOT NULL DEFAULT 1,
  "active_revision" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviewed_whole_paper_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviewed_whole_paper_attempts_ref_ck" CHECK ("attempt_ref" ~ '^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  CONSTRAINT "reviewed_whole_paper_attempts_operator_ck" CHECK ("operator_ref" ~ '^teacher:[1-9][0-9]*$'),
  CONSTRAINT "reviewed_whole_paper_attempts_privacy_owner_ck" CHECK ("privacy_owner_ref" = "operator_ref"),
  CONSTRAINT "reviewed_whole_paper_attempts_learner_ck" CHECK ("learner_ref" ~ '^student:[1-9][0-9]*$'),
  CONSTRAINT "reviewed_whole_paper_attempts_external_refs_ck" CHECK ("class_ref" ~ '^class:[1-9][0-9]*$' AND "binding_ref" ~ '^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' AND "course_ref" ~ '^course:[1-9][0-9]*$'),
  CONSTRAINT "reviewed_whole_paper_attempts_hash_ck" CHECK ("asset_content_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "reviewed_whole_paper_attempts_state_ck" CHECK ("state" IN ('created', 'recognizing', 'recognition_failed', 'review_required', 'grading', 'ready_to_confirm', 'publishing', 'confirmed', 'abandoned', 'expired')),
  CONSTRAINT "reviewed_whole_paper_attempts_version_ck" CHECK ("attempt_version" > 0 AND "active_revision" >= 0),
  CONSTRAINT "reviewed_whole_paper_attempts_expiry_ck" CHECK ("expires_at" IS NULL OR "expires_at" > "created_at")
);
ALTER TABLE "reviewed_whole_paper_attempts" ADD CONSTRAINT "reviewed_whole_paper_attempts_id_privacy_owner_key" UNIQUE ("id", "privacy_owner_ref");

CREATE TABLE "reviewed_whole_paper_items" (
  "id" SERIAL NOT NULL,
  "attempt_id" INTEGER NOT NULL,
  "item_ref" VARCHAR(120) NOT NULL,
  "item_ordinal" INTEGER NOT NULL,
  "state" VARCHAR(20) NOT NULL,
  "item_version" INTEGER NOT NULL DEFAULT 1,
  "max_points_centi" INTEGER,
  "earned_points_centi" INTEGER,
  "follow_up_disposition" VARCHAR(30),
  "question_snapshot_ref" VARCHAR(120),
  "question_snapshot_version" INTEGER,
  "question_snapshot_hash" CHAR(64),
  "lesson_ref" VARCHAR(100),
  "knowledge_point_ref" VARCHAR(120),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviewed_whole_paper_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviewed_whole_paper_items_attempt_fkey" FOREIGN KEY ("attempt_id") REFERENCES "reviewed_whole_paper_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reviewed_whole_paper_items_ref_ck" CHECK ("item_ref" ~ '^reviewed-whole-paper-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  CONSTRAINT "reviewed_whole_paper_items_ordinal_ck" CHECK ("item_ordinal" BETWEEN 1 AND 100),
  CONSTRAINT "reviewed_whole_paper_items_state_ck" CHECK ("state" IN ('active', 'removed')),
  CONSTRAINT "reviewed_whole_paper_items_version_ck" CHECK ("item_version" > 0),
  CONSTRAINT "reviewed_whole_paper_items_points_ck" CHECK (("max_points_centi" IS NULL AND "earned_points_centi" IS NULL) OR ("max_points_centi" IS NOT NULL AND "earned_points_centi" IS NOT NULL AND "max_points_centi" >= 0 AND "earned_points_centi" >= 0 AND "earned_points_centi" <= "max_points_centi")),
  CONSTRAINT "reviewed_whole_paper_items_follow_up_ck" CHECK ("follow_up_disposition" IS NULL OR "follow_up_disposition" IN ('no_follow_up', 'follow_up', 'score_only')),
  CONSTRAINT "reviewed_whole_paper_items_snapshot_shape_ck" CHECK (("question_snapshot_ref" IS NULL AND "question_snapshot_version" IS NULL AND "question_snapshot_hash" IS NULL AND "lesson_ref" IS NULL AND "knowledge_point_ref" IS NULL) OR ("question_snapshot_version" IS NOT NULL AND "question_snapshot_hash" IS NOT NULL AND "lesson_ref" IS NOT NULL AND "knowledge_point_ref" IS NOT NULL AND CASE WHEN "question_snapshot_ref" ~ '^question-snapshot:[1-9][0-9]*:[1-9][0-9]*$' THEN split_part("question_snapshot_ref", ':', 3)::INTEGER = "question_snapshot_version" AND "question_snapshot_hash" ~ '^[a-f0-9]{64}$' AND "lesson_ref" ~ '^lesson:[1-9][0-9]*$' AND "knowledge_point_ref" ~ '^knowledge-point:[1-9][0-9]*$' ELSE false END)),
  CONSTRAINT "reviewed_whole_paper_items_follow_up_eligibility_ck" CHECK ("follow_up_disposition" IS DISTINCT FROM 'follow_up' OR ("question_snapshot_ref" IS NOT NULL AND "max_points_centi" IS NOT NULL AND "earned_points_centi" IS NOT NULL))
);

CREATE TABLE "reviewed_whole_paper_revisions" (
  "id" SERIAL NOT NULL,
  "attempt_id" INTEGER NOT NULL,
  "revision" INTEGER NOT NULL,
  "privacy_owner_ref" VARCHAR(100) NOT NULL,
  "item_count" INTEGER NOT NULL,
  "total_max_points_centi" INTEGER NOT NULL,
  "total_earned_points_centi" INTEGER NOT NULL,
  "follow_up_item_count" INTEGER NOT NULL,
  "snapshot_hash" CHAR(64) NOT NULL,
  "private_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviewed_whole_paper_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviewed_whole_paper_revisions_attempt_id_key" UNIQUE ("attempt_id", "id"),
  CONSTRAINT "reviewed_whole_paper_revisions_attempt_privacy_owner_key" UNIQUE ("attempt_id", "id", "privacy_owner_ref"),
  CONSTRAINT "reviewed_whole_paper_revisions_attempt_fkey" FOREIGN KEY ("attempt_id", "privacy_owner_ref") REFERENCES "reviewed_whole_paper_attempts"("id", "privacy_owner_ref") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reviewed_whole_paper_revisions_privacy_owner_ck" CHECK ("privacy_owner_ref" ~ '^teacher:[1-9][0-9]*$'),
  CONSTRAINT "reviewed_whole_paper_revisions_shape_ck" CHECK ("revision" > 0 AND "item_count" BETWEEN 1 AND 100 AND "total_max_points_centi" BETWEEN 0 AND 10000000 AND "total_earned_points_centi" BETWEEN 0 AND "total_max_points_centi" AND "follow_up_item_count" BETWEEN 0 AND "item_count" AND "snapshot_hash" ~ '^[a-f0-9]{64}$' AND jsonb_typeof("private_snapshot") = 'object')
);

CREATE TABLE "reviewed_whole_paper_publication_receipts" (
  "id" SERIAL NOT NULL,
  "receipt_ref" UUID NOT NULL,
  "attempt_id" INTEGER NOT NULL,
  "revision_id" INTEGER NOT NULL,
  "publication_key" VARCHAR(180) NOT NULL,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "command_fingerprint" CHAR(64) NOT NULL,
  "privacy_owner_ref" VARCHAR(100) NOT NULL,
  "status" VARCHAR(20) NOT NULL,
  "evidence_ref" VARCHAR(160),
  "finalized_by_ref" VARCHAR(100),
  "finalized_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviewed_whole_paper_publication_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviewed_whole_paper_publication_receipts_attempt_fkey" FOREIGN KEY ("attempt_id") REFERENCES "reviewed_whole_paper_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reviewed_whole_paper_publication_receipts_revision_fkey" FOREIGN KEY ("attempt_id", "revision_id", "privacy_owner_ref") REFERENCES "reviewed_whole_paper_revisions"("attempt_id", "id", "privacy_owner_ref") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reviewed_whole_paper_publication_receipts_key_ck" CHECK ("publication_key" ~ '^whole-paper:reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[1-9][0-9]*$' AND length("idempotency_key") > 0 AND "command_fingerprint" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "reviewed_whole_paper_publication_receipts_privacy_owner_ck" CHECK ("privacy_owner_ref" ~ '^teacher:[1-9][0-9]*$'),
  CONSTRAINT "reviewed_whole_paper_publication_receipts_status_ck" CHECK ("status" IN ('pending', 'published', 'failed')),
  CONSTRAINT "reviewed_whole_paper_publication_receipts_finalizer_ck" CHECK ("finalized_by_ref" IS NULL OR "finalized_by_ref" ~ '^(teacher:[1-9][0-9]*|system:[a-z][a-z0-9_-]{0,79})$'),
  CONSTRAINT "reviewed_whole_paper_publication_receipts_shape_ck" CHECK (("status" = 'pending' AND "evidence_ref" IS NULL AND "finalized_by_ref" IS NULL AND "finalized_at" IS NULL) OR ("status" = 'published' AND "evidence_ref" IS NOT NULL AND "evidence_ref" ~ '^learning-evidence:[1-9][0-9]*$' AND "finalized_by_ref" IS NOT NULL AND "finalized_at" IS NOT NULL) OR ("status" = 'failed' AND "evidence_ref" IS NULL AND "finalized_at" IS NULL))
);

CREATE UNIQUE INDEX "reviewed_whole_paper_attempts_attempt_ref_key" ON "reviewed_whole_paper_attempts"("attempt_ref");
CREATE INDEX "reviewed_whole_paper_attempts_operator_state_updated_idx" ON "reviewed_whole_paper_attempts"("operator_ref", "state", "updated_at");
CREATE INDEX "reviewed_whole_paper_attempts_learner_state_updated_idx" ON "reviewed_whole_paper_attempts"("learner_ref", "state", "updated_at");
CREATE INDEX "reviewed_whole_paper_attempts_state_expiry_id_idx" ON "reviewed_whole_paper_attempts"("state", "expires_at", "id");
CREATE UNIQUE INDEX "reviewed_whole_paper_items_attempt_ref_key" ON "reviewed_whole_paper_items"("attempt_id", "item_ref");
CREATE UNIQUE INDEX "reviewed_whole_paper_items_active_attempt_ordinal_key" ON "reviewed_whole_paper_items"("attempt_id", "item_ordinal") WHERE "state" = 'active';
CREATE INDEX "reviewed_whole_paper_items_attempt_state_ordinal_idx" ON "reviewed_whole_paper_items"("attempt_id", "state", "item_ordinal");
CREATE UNIQUE INDEX "reviewed_whole_paper_revisions_attempt_revision_key" ON "reviewed_whole_paper_revisions"("attempt_id", "revision");
CREATE UNIQUE INDEX "reviewed_whole_paper_publication_receipts_receipt_ref_key" ON "reviewed_whole_paper_publication_receipts"("receipt_ref");
CREATE UNIQUE INDEX "reviewed_whole_paper_publication_receipts_publication_key_key" ON "reviewed_whole_paper_publication_receipts"("publication_key");
CREATE UNIQUE INDEX "reviewed_whole_paper_publication_receipts_attempt_idempotency_key_key" ON "reviewed_whole_paper_publication_receipts"("attempt_id", "idempotency_key");
CREATE INDEX "reviewed_whole_paper_publication_receipts_status_updated_id_idx" ON "reviewed_whole_paper_publication_receipts"("status", "updated_at", "id");
