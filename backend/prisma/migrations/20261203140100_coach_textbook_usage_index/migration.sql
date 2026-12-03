CREATE INDEX CONCURRENTLY "chat_messages_textbook_usage_at_idx" ON "public"."chat_messages" ("created_at")
    WHERE "role" = 'assistant' AND ("textbook_retrieval_trace" IS NOT NULL OR "sources" IS NOT NULL);
