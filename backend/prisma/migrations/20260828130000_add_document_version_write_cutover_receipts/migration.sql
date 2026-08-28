-- B2b expand only: online creation reservations and durable command receipts.
-- It does not enable the cutover or create any version generation by itself.
CREATE TABLE "document_version_source_reservations" (
  "id" SERIAL PRIMARY KEY,
  "knowledge_base_id" INTEGER NOT NULL,
  "source_sha256" VARCHAR(64) NOT NULL,
  "document_id" INTEGER NOT NULL UNIQUE,
  "created_by_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_version_source_reservations_kb_hash_key" UNIQUE ("knowledge_base_id", "source_sha256"),
  CONSTRAINT "document_version_source_reservations_id_document_key" UNIQUE ("id", "document_id"),
  CONSTRAINT "document_version_source_reservations_kb_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "knowledge_bases"("id") ON DELETE RESTRICT,
  CONSTRAINT "document_version_source_reservations_document_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE RESTRICT,
  CONSTRAINT "document_version_source_reservations_creator_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT
);

CREATE TABLE "document_version_write_receipts" (
  "id" SERIAL PRIMARY KEY,
  "command_ref" VARCHAR(160) NOT NULL UNIQUE,
  "entry_kind" VARCHAR(20) NOT NULL,
  "canonical_identity" VARCHAR(500) NOT NULL,
  "canonical_fingerprint" VARCHAR(64) NOT NULL,
  "knowledge_base_id" INTEGER NOT NULL,
  "actor_id" INTEGER NOT NULL,
  "source_sha256" VARCHAR(64) NOT NULL,
  "source_size_bytes" INTEGER NOT NULL,
  "staging_object_ref" VARCHAR(1000),
  "reservation_id" INTEGER,
  "document_id" INTEGER,
  "version_ref" VARCHAR(120),
  "status" VARCHAR(20) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "lease_token_hash" VARCHAR(64),
  "lease_expires_at" TIMESTAMP(3),
  "terminal_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_version_write_receipts_entry_identity_key" UNIQUE ("entry_kind", "canonical_identity"),
  CONSTRAINT "document_version_write_receipts_status_shape_ck" CHECK (
    (
      "status" = 'accepted'
      AND "version_ref" IS NULL
      AND "lease_token_hash" IS NULL
      AND "lease_expires_at" IS NULL
      AND "terminal_at" IS NULL
    )
    OR (
      "status" = 'building'
      AND "version_ref" IS NOT NULL
      AND "lease_token_hash" IS NOT NULL
      AND "lease_expires_at" IS NOT NULL
      AND "lease_expires_at" > "created_at"
      AND "terminal_at" IS NULL
    )
    OR (
      "status" IN ('ready', 'failed')
      AND "lease_token_hash" IS NULL
      AND "lease_expires_at" IS NULL
      AND "terminal_at" IS NOT NULL
    )
  ),
  CONSTRAINT "document_version_write_receipts_kb_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "knowledge_bases"("id") ON DELETE RESTRICT,
  CONSTRAINT "document_version_write_receipts_actor_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT,
  CONSTRAINT "document_version_write_receipts_reservation_document_fkey" FOREIGN KEY ("reservation_id", "document_id") REFERENCES "document_version_source_reservations"("id", "document_id") ON DELETE RESTRICT,
  CONSTRAINT "document_version_write_receipts_document_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE RESTRICT
);
CREATE INDEX "document_version_write_receipts_kb_hash_idx" ON "document_version_write_receipts"("knowledge_base_id", "source_sha256");
