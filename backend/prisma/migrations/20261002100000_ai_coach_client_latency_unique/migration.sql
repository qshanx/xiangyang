CREATE UNIQUE INDEX ai_call_metrics_coach_client_trace_unique
  ON ai_call_metrics (operation, (details->>'traceId'))
  WHERE operation = 'coach_client_chat';
