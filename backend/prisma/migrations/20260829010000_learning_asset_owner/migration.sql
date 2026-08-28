-- #49A: private learning asset owner. This is deliberately isolated from paper and document versioning.
CREATE TABLE "learning_assets" (
  "id" SERIAL PRIMARY KEY,
  "public_ref" UUID NOT NULL UNIQUE,
  "owner_id" INTEGER NOT NULL,
  "purpose" VARCHAR(40) NOT NULL DEFAULT 'tutor_attachment',
  "original_name" VARCHAR(500) NOT NULL,
  "detected_type" VARCHAR(80) NOT NULL,
  "detected_mime" VARCHAR(120) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "sha256" CHAR(64) NOT NULL,
  "private_object_key" VARCHAR(200) NOT NULL UNIQUE,
  "status" VARCHAR(30) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "failure_code" VARCHAR(100),
  "deleted_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learning_assets_status_check" CHECK ("status" IN ('staged','claimed','delete_pending','deleted','rejected')),
  CONSTRAINT "learning_assets_positive_size_check" CHECK ("size_bytes" > 0),
  CONSTRAINT "learning_assets_status_shape_check" CHECK (
    ("status" = 'deleted' AND "deleted_at" IS NOT NULL) OR
    ("status" <> 'deleted' AND "deleted_at" IS NULL)
  ),
  CONSTRAINT "learning_assets_rejection_shape_check" CHECK (
    ("status" = 'rejected' AND "failure_code" IS NOT NULL) OR
    ("status" <> 'rejected' AND "failure_code" IS NULL)
  ),
  CONSTRAINT "learning_assets_expiry_after_creation_check" CHECK ("expires_at" >= "created_at"),
  CONSTRAINT "learning_assets_private_object_key_not_empty_check" CHECK (length("private_object_key") > 0),
  CONSTRAINT "learning_assets_owner_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
ALTER TABLE "learning_assets" ADD CONSTRAINT "learning_assets_id_owner_key" UNIQUE ("id", "owner_id");
ALTER TABLE "learning_assets" ADD CONSTRAINT "learning_assets_id_owner_private_object_key" UNIQUE ("id", "owner_id", "private_object_key");
CREATE INDEX "learning_assets_owner_status_idx" ON "learning_assets"("owner_id", "status");

CREATE TABLE "learning_asset_stage_receipts" (
  "id" SERIAL PRIMARY KEY, "owner_id" INTEGER NOT NULL, "idempotency_key" VARCHAR(100) NOT NULL,
  "fingerprint" CHAR(64) NOT NULL, "asset_id" INTEGER, "phase" VARCHAR(30) NOT NULL,
  "staging_key" VARCHAR(200), "final_key" VARCHAR(200), "quarantine_key" VARCHAR(200),
  "lease_until" TIMESTAMP(3), "attempts" INTEGER NOT NULL DEFAULT 0, "failure_code" VARCHAR(100),
  "retention_until" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learning_asset_stage_receipts_phase_check" CHECK ("phase" IN ('receiving','promoted','committed','failed')),
  CONSTRAINT "learning_asset_stage_receipts_attempts_nonnegative_check" CHECK ("attempts" >= 0),
  CONSTRAINT "learning_asset_stage_receipts_key_not_empty_check" CHECK (
    ("staging_key" IS NULL OR length("staging_key") > 0) AND
    ("final_key" IS NULL OR length("final_key") > 0) AND
    ("quarantine_key" IS NULL OR length("quarantine_key") > 0)
  ),
  CONSTRAINT "learning_asset_stage_receipts_phase_shape_check" CHECK (
    ("phase" = 'receiving' AND "asset_id" IS NULL AND "staging_key" IS NOT NULL AND "final_key" IS NULL AND "quarantine_key" IS NULL AND "lease_until" IS NOT NULL AND "failure_code" IS NULL) OR
    ("phase" = 'promoted' AND "asset_id" IS NULL AND "staging_key" IS NULL AND "final_key" IS NOT NULL AND "quarantine_key" IS NULL AND "lease_until" IS NOT NULL AND "failure_code" IS NULL) OR
    ("phase" = 'committed' AND "asset_id" IS NOT NULL AND "staging_key" IS NULL AND "final_key" IS NOT NULL AND "quarantine_key" IS NULL AND "lease_until" IS NULL AND "failure_code" IS NULL) OR
    ("phase" = 'failed' AND "asset_id" IS NULL AND "staging_key" IS NULL AND "quarantine_key" IS NOT NULL AND "lease_until" IS NULL AND "failure_code" IS NOT NULL AND "retention_until" IS NOT NULL)
  ),
  CONSTRAINT "learning_asset_stage_receipts_owner_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
ALTER TABLE "learning_asset_stage_receipts" ADD CONSTRAINT "learning_asset_stage_receipts_owner_idempotency_key" UNIQUE ("owner_id", "idempotency_key"),
  ADD CONSTRAINT "learning_asset_stage_receipts_id_owner_key" UNIQUE ("id", "owner_id"),
  ADD CONSTRAINT "learning_asset_stage_receipts_id_owner_staging_key" UNIQUE ("id", "owner_id", "staging_key"),
  ADD CONSTRAINT "learning_asset_stage_receipts_id_owner_quarantine_key" UNIQUE ("id", "owner_id", "quarantine_key"),
  ADD CONSTRAINT "learning_asset_stage_receipts_asset_owner_fkey" FOREIGN KEY ("asset_id", "owner_id") REFERENCES "learning_assets"("id", "owner_id") ON DELETE RESTRICT;
CREATE INDEX "learning_asset_stage_receipts_phase_lease_idx" ON "learning_asset_stage_receipts"("phase", "lease_until");

CREATE TABLE "learning_asset_usages" (
  "id" SERIAL PRIMARY KEY, "asset_id" INTEGER NOT NULL, "owner_id" INTEGER NOT NULL,
  "usage_ref" VARCHAR(200) NOT NULL, "status" VARCHAR(20) NOT NULL,
  "revoked_at" TIMESTAMP(3), "revoke_reason" VARCHAR(100), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learning_asset_usages_status_check" CHECK ("status" IN ('active','revoked')),
  CONSTRAINT "learning_asset_usages_owner_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
ALTER TABLE "learning_asset_usages" ADD CONSTRAINT "learning_asset_usages_asset_owner_fkey" FOREIGN KEY ("asset_id", "owner_id") REFERENCES "learning_assets"("id", "owner_id") ON DELETE RESTRICT,
  ADD CONSTRAINT "learning_asset_usages_asset_one_usage_key" UNIQUE ("asset_id"),
  ADD CONSTRAINT "learning_asset_usages_owner_usage_ref_key" UNIQUE ("owner_id", "usage_ref");
CREATE INDEX "learning_asset_usages_owner_status_idx" ON "learning_asset_usages"("owner_id", "status");

CREATE TABLE "learning_asset_cleanup_intents" (
  "id" SERIAL PRIMARY KEY, "intent_ref" UUID NOT NULL UNIQUE, "target_kind" VARCHAR(30) NOT NULL,
  "target_key" VARCHAR(200) NOT NULL, "owner_id" INTEGER NOT NULL, "asset_id" INTEGER, "receipt_id" INTEGER,
  "reason" VARCHAR(100) NOT NULL, "not_before" TIMESTAMP(3) NOT NULL, "authorization_hash" CHAR(64) NOT NULL,
  "status" VARCHAR(20) NOT NULL, "available_at" TIMESTAMP(3) NOT NULL, "lease_until" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0, "failure_code" VARCHAR(1000), "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learning_asset_cleanup_intents_status_check" CHECK ("status" IN ('pending','leased','completed')),
  CONSTRAINT "learning_asset_cleanup_intents_attempts_nonnegative_check" CHECK ("attempts" >= 0),
  CONSTRAINT "learning_asset_cleanup_intents_owner_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT,
  CONSTRAINT "learning_asset_cleanup_intents_target_kind_xor_check" CHECK (("target_kind" = 'asset_final' AND "asset_id" IS NOT NULL AND "receipt_id" IS NULL) OR ("target_kind" IN ('receipt_staging','quarantine') AND "asset_id" IS NULL AND "receipt_id" IS NOT NULL)),
  CONSTRAINT "learning_asset_cleanup_intents_target_key_not_empty_check" CHECK (length("target_key") > 0),
  CONSTRAINT "learning_asset_cleanup_intents_time_check" CHECK ("available_at" >= "not_before"),
  CONSTRAINT "learning_asset_cleanup_intents_status_shape_check" CHECK (
    ("status" = 'pending' AND "lease_until" IS NULL AND "completed_at" IS NULL) OR
    ("status" = 'leased' AND "lease_until" IS NOT NULL AND "completed_at" IS NULL) OR
    ("status" = 'completed' AND "lease_until" IS NULL AND "completed_at" IS NOT NULL)
  ),
  CONSTRAINT "learning_asset_cleanup_intents_target_key_unique" UNIQUE ("target_kind", "target_key")
);
ALTER TABLE "learning_asset_cleanup_intents" ADD CONSTRAINT "learning_asset_cleanup_intents_asset_owner_fkey" FOREIGN KEY ("asset_id", "owner_id") REFERENCES "learning_assets"("id", "owner_id") ON DELETE RESTRICT,
  ADD CONSTRAINT "learning_asset_cleanup_intents_receipt_owner_fkey" FOREIGN KEY ("receipt_id", "owner_id") REFERENCES "learning_asset_stage_receipts"("id", "owner_id") ON DELETE RESTRICT;
CREATE INDEX "learning_asset_cleanup_intents_status_available_at_idx" ON "learning_asset_cleanup_intents"("status", "available_at");

CREATE OR REPLACE FUNCTION enforce_learning_asset_cleanup_intent_target()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE stored_key text;
BEGIN
  IF NEW.target_kind = 'asset_final' THEN
    SELECT private_object_key INTO stored_key FROM learning_assets WHERE id = NEW.asset_id AND owner_id = NEW.owner_id FOR KEY SHARE;
  ELSIF NEW.target_kind = 'receipt_staging' THEN
    SELECT staging_key INTO stored_key FROM learning_asset_stage_receipts WHERE id = NEW.receipt_id AND owner_id = NEW.owner_id FOR KEY SHARE;
  ELSIF NEW.target_kind = 'quarantine' THEN
    SELECT quarantine_key INTO stored_key FROM learning_asset_stage_receipts WHERE id = NEW.receipt_id AND owner_id = NEW.owner_id FOR KEY SHARE;
  ELSE RAISE EXCEPTION 'invalid learning asset cleanup target kind';
  END IF;
  IF NOT FOUND OR stored_key IS DISTINCT FROM NEW.target_key THEN RAISE EXCEPTION 'invalid learning asset cleanup target'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER learning_asset_cleanup_intents_target_guard BEFORE INSERT OR UPDATE OF target_kind, target_key, owner_id, asset_id, receipt_id ON learning_asset_cleanup_intents FOR EACH ROW EXECUTE FUNCTION enforce_learning_asset_cleanup_intent_target();
