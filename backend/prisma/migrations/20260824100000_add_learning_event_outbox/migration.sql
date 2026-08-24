CREATE TABLE "learning_event_outbox" (
    "id" SERIAL NOT NULL,
    "event_id" VARCHAR(200) NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "aggregate_ref" VARCHAR(200) NOT NULL,
    "state_version" INTEGER NOT NULL,
    "correlation_id" VARCHAR(100) NOT NULL,
    "causation_id" VARCHAR(100),
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMP(3),
    "last_error" VARCHAR(1000),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_event_outbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "learning_event_outbox_event_id_key"
ON "learning_event_outbox"("event_id");

CREATE INDEX "learning_event_outbox_status_available_at_id_idx"
ON "learning_event_outbox"("status", "available_at", "id");

CREATE INDEX "learning_event_outbox_aggregate_ref_state_version_idx"
ON "learning_event_outbox"("aggregate_ref", "state_version");

CREATE INDEX "learning_event_outbox_correlation_id_idx"
ON "learning_event_outbox"("correlation_id");
