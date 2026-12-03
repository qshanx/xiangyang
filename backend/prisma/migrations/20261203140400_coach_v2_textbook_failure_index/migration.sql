CREATE INDEX CONCURRENTLY "chat_messages_v2_textbook_failure_at_idx" ON "public"."chat_messages_v2"
    (("textbook_retrieval_trace"->'kbIds'), "created_at" DESC, "id" DESC)
    WHERE "role" = 'assistant' AND "textbook_retrieval_trace"->>'reason' IS NOT NULL;
