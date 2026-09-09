CREATE TABLE "ai_call_metrics" (
  "id" SERIAL PRIMARY KEY,
  "operation" VARCHAR(40) NOT NULL,
  "model_code" VARCHAR(200) NOT NULL,
  "provider" VARCHAR(80) NOT NULL,
  "route" VARCHAR(20) NOT NULL,
  "streaming" BOOLEAN NOT NULL,
  "outcome" VARCHAR(20) NOT NULL,
  "elapsed_ms" INTEGER NOT NULL CHECK ("elapsed_ms" >= 0),
  "first_content_ms" INTEGER CHECK ("first_content_ms" >= 0 AND "first_content_ms" <= "elapsed_ms"),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ai_call_metrics_created_at_idx" ON "ai_call_metrics"("created_at");
CREATE INDEX "ai_call_metrics_operation_model_code_created_at_idx" ON "ai_call_metrics"("operation", "model_code", "created_at");
