CREATE TABLE "learner_activity_identities" (
  "id" SERIAL NOT NULL,
  "public_id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "learner_id" INTEGER NOT NULL,
  "evidence_ref" VARCHAR(50) NOT NULL,
  "kind" VARCHAR(30) NOT NULL,
  "occurred_at" TIMESTAMP(3) NOT NULL,
  "local_date" VARCHAR(10) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "learner_activity_identities_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "learner_activity_identities_public_id_key" ON "learner_activity_identities"("public_id");
CREATE UNIQUE INDEX "learner_activity_identities_evidence_ref_key" ON "learner_activity_identities"("evidence_ref");
CREATE INDEX "learner_activity_identities_learner_id_occurred_at_public_id_idx" ON "learner_activity_identities"("learner_id", "occurred_at" DESC, "public_id" DESC);
CREATE INDEX "learner_activity_identities_learner_id_kind_occurred_at_public_id_idx" ON "learner_activity_identities"("learner_id", "kind", "occurred_at" DESC, "public_id" DESC);
CREATE INDEX "learner_activity_identities_learner_id_local_date_idx" ON "learner_activity_identities"("learner_id", "local_date");
ALTER TABLE "learner_activity_identities" ADD CONSTRAINT "learner_activity_identities_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "learner_activity_index_states" (
  "learner_id" INTEGER NOT NULL,
  "indexed_source_version" VARCHAR(2048),
  "backfill_source_version" VARCHAR(2048),
  "backfill_cursor" VARCHAR(50),
  "backfill_status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "learner_activity_index_states_pkey" PRIMARY KEY ("learner_id")
);
ALTER TABLE "learner_activity_index_states" ADD CONSTRAINT "learner_activity_index_states_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "learner_activity_inbox" (
  "id" SERIAL NOT NULL,
  "event_id" VARCHAR(100) NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "evidence_ref" VARCHAR(50) NOT NULL,
  "occurred_at" TIMESTAMP(3) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMP(3),
  CONSTRAINT "learner_activity_inbox_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "learner_activity_inbox_event_id_key" ON "learner_activity_inbox"("event_id");
CREATE UNIQUE INDEX "learner_activity_inbox_evidence_ref_key" ON "learner_activity_inbox"("evidence_ref");
CREATE INDEX "learner_activity_inbox_learner_id_status_occurred_at_idx" ON "learner_activity_inbox"("learner_id", "status", "occurred_at");
ALTER TABLE "learner_activity_inbox" ADD CONSTRAINT "learner_activity_inbox_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
