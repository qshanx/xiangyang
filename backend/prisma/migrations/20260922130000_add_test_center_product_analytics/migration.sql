ALTER TABLE product_analytics_events DROP CONSTRAINT product_analytics_events_action_check;
ALTER TABLE product_analytics_events DROP CONSTRAINT product_analytics_events_module_action_check;
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_action_check
  CHECK (action IN ('module_viewed', 'question_viewed', 'coaching_opened', 'active_time', 'test_deadline_blocked', 'test_save_conflict'));
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_module_action_check
  CHECK (
    (module IN ('ai_coach', 'wrong_book') AND action IN ('module_viewed', 'active_time'))
    OR (module = 'wrong_book' AND action IN ('question_viewed', 'coaching_opened'))
    OR (module = 'test_center' AND action IN ('test_deadline_blocked', 'test_save_conflict'))
  );
ALTER TABLE product_analytics_events DROP CONSTRAINT product_analytics_events_module_check;
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_module_check
  CHECK (module IN ('ai_coach', 'wrong_book', 'test_center'));
