CREATE TABLE "learning_evidence_records" (
    "id" SERIAL NOT NULL,
    "evidence_version" INTEGER NOT NULL DEFAULT 1,
    "learner_id" INTEGER NOT NULL,
    "behavior_type" VARCHAR(40) NOT NULL,
    "source_type" VARCHAR(40) NOT NULL,
    "source_ref" VARCHAR(200) NOT NULL,
    "content_refs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "knowledge_point_refs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "result" JSONB NOT NULL,
    "evidence" JSONB,
    "request_id" VARCHAR(100) NOT NULL,
    "correlation_id" VARCHAR(100) NOT NULL,
    "causation_id" VARCHAR(100),
    "idempotency_key" VARCHAR(200) NOT NULL,
    "payload_hash" CHAR(64) NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_evidence_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "learning_evidence_records_idempotency_key_key"
ON "learning_evidence_records"("idempotency_key");

CREATE INDEX "learning_evidence_records_learner_id_occurred_at_idx"
ON "learning_evidence_records"("learner_id", "occurred_at");

CREATE INDEX "learning_evidence_records_behavior_type_occurred_at_idx"
ON "learning_evidence_records"("behavior_type", "occurred_at");

CREATE INDEX "learning_evidence_records_source_ref_idx"
ON "learning_evidence_records"("source_ref");

CREATE INDEX "learning_evidence_records_correlation_id_idx"
ON "learning_evidence_records"("correlation_id");

ALTER TABLE "learning_evidence_records"
ADD CONSTRAINT "learning_evidence_records_learner_id_fkey"
FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
