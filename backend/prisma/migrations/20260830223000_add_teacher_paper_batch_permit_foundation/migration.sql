-- #93 LearningAccess-private permit foundation. It authorizes a future batch
-- owner but does not create batches, grant files, or expose any HTTP route.
CREATE TABLE "teacher_paper_batch_permits" (
  "id" SERIAL NOT NULL,
  "permit_ref" VARCHAR(120) NOT NULL,
  "actor_ref" VARCHAR(80) NOT NULL,
  "active_role" VARCHAR(30) NOT NULL,
  "class_ref" VARCHAR(100) NOT NULL,
  "unit_ref" VARCHAR(100) NOT NULL,
  "teaching_scope_ref" VARCHAR(200) NOT NULL,
  "learner_count" INTEGER NOT NULL,
  "request_fingerprint" CHAR(64) NOT NULL,
  "business_key" VARCHAR(160) NOT NULL,
  "credential_hash" CHAR(64) NOT NULL,
  "status" VARCHAR(20) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "claimed_at" TIMESTAMP(3),
  "consumed_at" TIMESTAMP(3),
  "consumed_batch_ref" VARCHAR(100),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_paper_batch_permits_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_paper_batch_permits_ref_ck" CHECK ("permit_ref" ~ '^teacher-paper-batch-permit:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  CONSTRAINT "teacher_paper_batch_permits_actor_ck" CHECK ("actor_ref" ~ '^teacher:[1-9][0-9]*$' AND "active_role" = 'teacher'),
  CONSTRAINT "teacher_paper_batch_permits_scope_ck" CHECK ("class_ref" ~ '^class:[1-9][0-9]*$' AND "unit_ref" ~ '^lesson:[1-9][0-9]*$' AND "teaching_scope_ref" ~ '^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  CONSTRAINT "teacher_paper_batch_permits_hash_ck" CHECK ("request_fingerprint" ~ '^[a-f0-9]{64}$' AND "credential_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "teacher_paper_batch_permits_business_key_ck" CHECK ("business_key" ~ '^[a-z][a-z0-9:_-]{0,159}$'),
  CONSTRAINT "teacher_paper_batch_permits_state_ck" CHECK (
    "state_version" > 0 AND "learner_count" BETWEEN 2 AND 60
    AND "status" IN ('issued', 'claimed', 'consumed', 'expired', 'revoked')
    AND (("status" = 'issued' AND "claimed_at" IS NULL AND "consumed_at" IS NULL AND "consumed_batch_ref" IS NULL)
      OR ("status" = 'claimed' AND "claimed_at" IS NOT NULL AND "consumed_at" IS NULL AND "consumed_batch_ref" IS NULL)
      OR ("status" = 'consumed' AND "claimed_at" IS NOT NULL AND "consumed_at" IS NOT NULL AND "consumed_batch_ref" ~ '^paper-assessment-batch:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
      OR ("status" IN ('expired', 'revoked') AND "consumed_at" IS NULL AND "consumed_batch_ref" IS NULL))
  ),
  CONSTRAINT "teacher_paper_batch_permits_expiry_ck" CHECK ("expires_at" > "created_at")
);
ALTER TABLE "teacher_paper_batch_permits" ADD CONSTRAINT "teacher_paper_batch_permits_id_actor_key" UNIQUE ("id", "actor_ref");

CREATE TABLE "teacher_paper_batch_permit_learners" (
  "id" SERIAL NOT NULL,
  "permit_id" INTEGER NOT NULL,
  "ordinal" INTEGER NOT NULL,
  "learner_ref" VARCHAR(100) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_paper_batch_permit_learners_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_paper_batch_permit_learners_permit_fkey" FOREIGN KEY ("permit_id") REFERENCES "teacher_paper_batch_permits"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_paper_batch_permit_learners_ordinal_ck" CHECK ("ordinal" BETWEEN 1 AND 60),
  CONSTRAINT "teacher_paper_batch_permit_learners_ref_ck" CHECK ("learner_ref" ~ '^student:[1-9][0-9]*$')
);
CREATE UNIQUE INDEX "teacher_paper_batch_permits_permit_ref_key" ON "teacher_paper_batch_permits"("permit_ref");
CREATE UNIQUE INDEX "teacher_paper_batch_permits_business_key_key" ON "teacher_paper_batch_permits"("business_key");
CREATE INDEX "teacher_paper_batch_permits_actor_status_expiry_idx" ON "teacher_paper_batch_permits"("actor_ref", "status", "expires_at");
CREATE INDEX "teacher_paper_batch_permits_status_expiry_id_idx" ON "teacher_paper_batch_permits"("status", "expires_at", "id");
CREATE UNIQUE INDEX "teacher_paper_batch_permit_learners_permit_ordinal_key" ON "teacher_paper_batch_permit_learners"("permit_id", "ordinal");
CREATE UNIQUE INDEX "teacher_paper_batch_permit_learners_permit_learner_key" ON "teacher_paper_batch_permit_learners"("permit_id", "learner_ref");
CREATE INDEX "teacher_paper_batch_permit_learners_permit_ordinal_idx" ON "teacher_paper_batch_permit_learners"("permit_id", "ordinal");
