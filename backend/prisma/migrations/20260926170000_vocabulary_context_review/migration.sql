-- Additive adaptation to the existing main vocabulary tables. No history rewrite.
ALTER TABLE "public"."vocabulary_entries" ADD COLUMN "contexts" JSONB;
ALTER TABLE "public"."vocabulary_direction_states" ADD COLUMN "last_outcome" VARCHAR(30), ADD COLUMN "last_context_id" VARCHAR(80);
ALTER TABLE "public"."vocabulary_learning_round_tasks" ADD COLUMN "review_data" JSONB;
