-- Client-measured experience events: ai_answer (AI 教练回答全程) and render_timing (前端渲染耗时).
-- details is a flat object of bounded operational numbers; no learner content.
-- DROP ... IF EXISTS keeps this idempotent on db-push baselines (no named analytics constraints).
ALTER TABLE product_analytics_events ADD COLUMN details JSONB;
ALTER TABLE product_analytics_events DROP CONSTRAINT IF EXISTS product_analytics_events_action_check;
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_action_check
  CHECK (action IN ('module_viewed', 'question_viewed', 'coaching_opened', 'active_time', 'ai_answer', 'render_timing', 'test_deadline_blocked', 'test_save_conflict'));
ALTER TABLE product_analytics_events DROP CONSTRAINT IF EXISTS product_analytics_events_module_action_check;
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_module_action_check
  CHECK (
    (module IN ('ai_coach', 'wrong_book') AND action IN ('module_viewed', 'active_time', 'render_timing'))
    OR (module = 'wrong_book' AND action IN ('question_viewed', 'coaching_opened'))
    OR (module = 'ai_coach' AND action = 'ai_answer')
    OR (module = 'test_center' AND action IN ('test_deadline_blocked', 'test_save_conflict'))
  );
ALTER TABLE product_analytics_events DROP CONSTRAINT IF EXISTS product_analytics_events_timing_check;
ALTER TABLE product_analytics_events ADD CONSTRAINT product_analytics_events_timing_check CHECK (
  (action = 'active_time' AND usage_id IS NOT NULL AND active_seconds BETWEEN 1 AND 15 AND details IS NULL)
  OR (action IN ('module_viewed', 'question_viewed', 'coaching_opened', 'test_deadline_blocked', 'test_save_conflict') AND usage_id IS NULL AND active_seconds = 0 AND details IS NULL)
  OR (action IN ('ai_answer', 'render_timing') AND usage_id IS NULL AND active_seconds = 0 AND details IS NOT NULL)
);
