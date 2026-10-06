CREATE UNIQUE INDEX ai_call_metrics_photo_client_trace_unique ON ai_call_metrics (operation, (details->>'traceId')) WHERE operation LIKE 'photo_client_%';
