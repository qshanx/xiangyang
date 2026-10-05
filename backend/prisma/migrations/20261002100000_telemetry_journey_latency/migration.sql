CREATE SCHEMA IF NOT EXISTS telemetry;

CREATE TABLE telemetry.journey_latency (
  id SERIAL PRIMARY KEY,
  journey VARCHAR(40) NOT NULL CHECK (journey = 'ai_coach_chat'),
  source VARCHAR(10) NOT NULL CHECK (source IN ('client', 'server')),
  trace_id UUID NOT NULL,
  session_id INTEGER NOT NULL,
  mode VARCHAR(20) NOT NULL CHECK (mode IN ('ordinary', 'learning')),
  outcome VARCHAR(20) NOT NULL CHECK (outcome IN ('success', 'failed', 'cancelled')),
  timed_out BOOLEAN NOT NULL DEFAULT false,
  fallback BOOLEAN,
  session_ready_ms INTEGER CHECK (session_ready_ms >= 0),
  headers_ms INTEGER CHECK (headers_ms >= 0),
  first_content_ms INTEGER CHECK (first_content_ms >= 0),
  first_frame_ms INTEGER CHECK (first_frame_ms >= 0),
  elapsed_ms INTEGER NOT NULL CHECK (elapsed_ms BETWEEN 0 AND 600000),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT journey_latency_journey_source_trace_id_key UNIQUE (journey, source, trace_id)
);

CREATE INDEX journey_latency_created_at_idx ON telemetry.journey_latency (created_at);
CREATE INDEX journey_latency_trace_id_idx ON telemetry.journey_latency (trace_id);
