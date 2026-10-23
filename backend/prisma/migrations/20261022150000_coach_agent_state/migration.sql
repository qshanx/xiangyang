-- Additive: historical messages/models remain NULL. Retain these columns on rollback.
ALTER TABLE "public"."chat_messages" ADD COLUMN "agent_state" JSONB;
ALTER TABLE "public"."ai_models" ADD COLUMN "agent_capability" JSONB;
