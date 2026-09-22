CREATE TABLE "product_analytics_collection" (
  "id" INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);
INSERT INTO "product_analytics_collection" (id) VALUES (1);
CREATE TABLE "product_analytics_events" (
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "event_id" VARCHAR(100) NOT NULL,
  "module" VARCHAR(20) NOT NULL CHECK (module IN ('ai_coach', 'wrong_book')),
  "action" VARCHAR(30) NOT NULL CHECK (action IN ('module_viewed', 'question_viewed', 'coaching_opened')),
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
  PRIMARY KEY ("user_id", "event_id"),
  CHECK (action = 'module_viewed' OR module = 'wrong_book')
);
CREATE INDEX "product_analytics_events_received_at_idx" ON "product_analytics_events" ("received_at");
INSERT INTO permissions (code, name, module, module_name, action)
VALUES ('product_analytics:view', '查看客户使用分析', 'product_analytics', '客户使用分析', 'view')
ON CONFLICT (code) DO NOTHING;
