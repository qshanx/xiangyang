CREATE TABLE "learner_insight_snapshots" (
    "learner_id" INTEGER NOT NULL,
    "source_version" INTEGER NOT NULL,
    "as_of" TIMESTAMP(3),
    "correlation_id" VARCHAR(100),
    "state" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learner_insight_snapshots_pkey" PRIMARY KEY ("learner_id")
);

CREATE TABLE "learner_insight_processed_events" (
    "id" SERIAL NOT NULL,
    "event_id" VARCHAR(200) NOT NULL,
    "learner_id" INTEGER NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_insight_processed_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "learner_insight_snapshots_as_of_idx"
ON "learner_insight_snapshots"("as_of");

CREATE UNIQUE INDEX "learner_insight_processed_events_event_id_key"
ON "learner_insight_processed_events"("event_id");

CREATE INDEX "learner_insight_processed_events_learner_id_processed_at_idx"
ON "learner_insight_processed_events"("learner_id", "processed_at");

ALTER TABLE "learner_insight_processed_events"
ADD CONSTRAINT "learner_insight_processed_events_learner_id_fkey"
FOREIGN KEY ("learner_id") REFERENCES "learner_insight_snapshots"("learner_id")
ON DELETE CASCADE ON UPDATE CASCADE;
