-- LearningPlan 私有只读分页快照：纯新增，不回填、不改写 FamilyAgreement 事实。
CREATE TABLE "guardian_family_agreement_page_snapshots" (
  "snapshot_ref" UUID NOT NULL,
  "parent_id" INTEGER NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "as_of" TIMESTAMP(3) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL,
  "schema_version" INTEGER NOT NULL,
  "item_count" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "guardian_family_agreement_page_snapshots_pkey" PRIMARY KEY ("snapshot_ref"),
  CONSTRAINT "guardian_family_agreement_page_snapshots_expiry_check" CHECK ("expires_at" > "created_at"),
  CONSTRAINT "guardian_family_agreement_page_snapshots_ttl_check" CHECK ("expires_at" <= "created_at" + INTERVAL '15 minutes'),
  CONSTRAINT "guardian_family_agreement_page_snapshots_item_count_check" CHECK ("item_count" >= 0)
);
CREATE INDEX "guardian_family_agreement_page_snapshots_expires_at_idx"
  ON "guardian_family_agreement_page_snapshots"("expires_at");

CREATE TABLE "guardian_family_agreement_page_snapshot_items" (
  "id" SERIAL NOT NULL,
  "snapshot_ref" UUID NOT NULL,
  "ordinal" INTEGER NOT NULL,
  "agreement_ref" VARCHAR(60) NOT NULL,
  "safe_title" VARCHAR(200) NOT NULL,
  "candidate_type" VARCHAR(40) NOT NULL,
  "status" VARCHAR(20) NOT NULL,
  "proposed_at" TIMESTAMP(3) NOT NULL,
  "proposed_for" TIMESTAMP(3) NOT NULL,
  "confirmed_at" TIMESTAMP(3),
  "confirmed_for" TIMESTAMP(3),
  "status_changed_at" TIMESTAMP(3),
  "effective_status_at" TIMESTAMP(3) NOT NULL,
  "is_rescheduled" BOOLEAN NOT NULL,
  CONSTRAINT "guardian_family_agreement_page_snapshot_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "guardian_family_agreement_page_snapshot_items_ordinal_check" CHECK ("ordinal" >= 0),
  CONSTRAINT "guardian_family_agreement_page_snapshot_items_snapshot_ref_fkey"
    FOREIGN KEY ("snapshot_ref") REFERENCES "guardian_family_agreement_page_snapshots"("snapshot_ref")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "guardian_family_agreement_snapshot_item_ordinal_key"
    UNIQUE ("snapshot_ref", "ordinal"),
  CONSTRAINT "guardian_family_agreement_snapshot_item_agreement_key"
    UNIQUE ("snapshot_ref", "agreement_ref")
);
