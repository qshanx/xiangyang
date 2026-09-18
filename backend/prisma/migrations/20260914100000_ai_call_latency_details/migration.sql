ALTER TABLE ai_call_metrics ADD COLUMN details JSONB;
CREATE INDEX ai_call_metrics_trace_idx ON ai_call_metrics ((details->>'traceId')) WHERE details IS NOT NULL;
CREATE UNIQUE INDEX ai_call_metrics_client_trace_unique ON ai_call_metrics (operation, (details->>'traceId')) WHERE operation LIKE 'wrongbook_client_%';
