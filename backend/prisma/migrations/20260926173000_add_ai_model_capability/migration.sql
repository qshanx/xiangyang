ALTER TABLE "ai_models"
  ADD COLUMN "capability" VARCHAR(32) NOT NULL DEFAULT 'chat';

ALTER TABLE "ai_models"
  ADD CONSTRAINT "ai_models_capability_check"
  CHECK ("capability" IN ('chat', 'transcription'));

CREATE INDEX "ai_models_capability_is_active_idx"
  ON "ai_models" ("capability", "is_active");
