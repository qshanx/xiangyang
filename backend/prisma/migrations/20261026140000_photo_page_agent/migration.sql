-- Additive only: legacy region candidates and gateway capability proofs remain unchanged.
ALTER TABLE "public"."ai_models" ADD COLUMN "photo_agent_capability" JSONB;
ALTER TABLE "public"."photo_study_pages" ADD COLUMN "agent_state" JSONB;
ALTER TABLE "public"."photo_study_candidates" ADD COLUMN "source" JSONB, ADD COLUMN "review" JSONB;
