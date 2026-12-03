CREATE INDEX CONCURRENTLY "chat_messages_v2_textbook_sources_at_idx" ON "public"."chat_messages_v2" ("created_at")
    WHERE "role" = 'assistant' AND ("textbook_retrieval_trace" IS NOT NULL OR "sources" IS NOT NULL);
