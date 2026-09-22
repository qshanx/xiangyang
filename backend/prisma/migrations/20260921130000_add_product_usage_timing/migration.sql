ALTER TABLE product_analytics_collection ADD COLUMN timing_started_at TIMESTAMP(3) DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC');
ALTER TABLE product_analytics_events ADD COLUMN usage_id VARCHAR(100);
ALTER TABLE product_analytics_events ADD COLUMN active_seconds SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE product_analytics_events DROP CONSTRAINT product_analytics_events_action_check;
ALTER TABLE product_analytics_events DROP CONSTRAINT product_analytics_events_check;
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_action_check
  CHECK (action IN ('module_viewed', 'question_viewed', 'coaching_opened', 'active_time'));
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_module_action_check
  CHECK (action IN ('module_viewed', 'active_time') OR module = 'wrong_book');
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_timing_check CHECK (
  (action = 'active_time' AND usage_id IS NOT NULL AND active_seconds BETWEEN 1 AND 15)
  OR (action <> 'active_time' AND usage_id IS NULL AND active_seconds = 0)
);
