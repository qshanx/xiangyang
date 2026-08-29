-- #73: durable, safe-only replay journal for round-aware V1 SSE.
CREATE TABLE "learning_round_stream_journal" (
  "id" SERIAL PRIMARY KEY,
  "round_id" INTEGER NOT NULL REFERENCES "learning_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "event_id" INTEGER NOT NULL CHECK ("event_id" > 0),
  "round_version" INTEGER NOT NULL CHECK ("round_version" > 0),
  "correlation_id" VARCHAR(100) NOT NULL,
  "event_type" VARCHAR(30) NOT NULL CHECK ("event_type" IN ('text_delta', 'completed', 'failed')),
  "safe_text" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("round_id", "event_id")
);
CREATE INDEX "learning_round_stream_journal_round_id_idempotency_key_event_id_idx" ON "learning_round_stream_journal"("round_id", "idempotency_key", "event_id");

CREATE TABLE "learning_round_stream_attempts" (
  "id" SERIAL PRIMARY KEY,
  "round_id" INTEGER NOT NULL REFERENCES "learning_rounds"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "request_fingerprint" CHAR(64) NOT NULL,
  "round_version" INTEGER NOT NULL CHECK ("round_version" > 0),
  "correlation_id" VARCHAR(100) NOT NULL,
  "state" VARCHAR(20) NOT NULL CHECK ("state" IN ('claimed', 'completed', 'failed')),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("round_id", "idempotency_key")
);
CREATE UNIQUE INDEX "learning_round_stream_attempts_one_claimed"
  ON "learning_round_stream_attempts"("round_id") WHERE "state" = 'claimed';
