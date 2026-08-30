-- #110 private OCR-text manual revision stream. It deliberately does not alter
-- the existing scoring revision, item, Evidence, Outbox, or publication tables.
CREATE TABLE "reviewed_whole_paper_manual_revisions" (
  "id" SERIAL NOT NULL,
  "revision_ref" VARCHAR(120) NOT NULL,
  "attempt_id" INTEGER NOT NULL,
  "privacy_owner_ref" VARCHAR(100) NOT NULL,
  "source_revision" INTEGER NOT NULL,
  "revision" INTEGER NOT NULL,
  "source_attempt_version" INTEGER NOT NULL,
  "attempt_version" INTEGER NOT NULL,
  "input_hash" CHAR(64) NOT NULL,
  "output_hash" CHAR(64) NOT NULL,
  "snapshot_hash" CHAR(64) NOT NULL,
  "operations" JSONB NOT NULL,
  "private_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviewed_whole_paper_manual_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_ref_key" UNIQUE ("revision_ref"),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_attempt_revision_key" UNIQUE ("attempt_id", "revision"),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_attempt_source_version_key" UNIQUE ("attempt_id", "source_attempt_version"),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_attempt_owner_fkey" FOREIGN KEY ("attempt_id", "privacy_owner_ref") REFERENCES "reviewed_whole_paper_attempts"("id", "privacy_owner_ref") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reviewed_whole_paper_manual_revisions_owner_ck" CHECK ("privacy_owner_ref" ~ '^teacher:[1-9][0-9]*$'),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_ref_ck" CHECK ("revision_ref" ~ '^reviewed-whole-paper-manual-revision:[a-f0-9]{64}$'),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_revision_ck" CHECK ("source_revision" >= 0 AND "revision" = "source_revision" + 1),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_version_ck" CHECK ("source_attempt_version" > 0 AND "attempt_version" = "source_attempt_version" + 1),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_hash_ck" CHECK ("input_hash" ~ '^[a-f0-9]{64}$' AND "output_hash" ~ '^[a-f0-9]{64}$' AND "snapshot_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_operations_ck" CHECK (jsonb_typeof("operations") = 'array'),
  CONSTRAINT "reviewed_whole_paper_manual_revisions_snapshot_ck" CHECK (jsonb_typeof("private_snapshot") = 'object')
);

CREATE INDEX "reviewed_whole_paper_manual_revisions_attempt_owner_revision_idx" ON "reviewed_whole_paper_manual_revisions"("attempt_id", "privacy_owner_ref", "revision");
