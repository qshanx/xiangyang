-- Additive; old messages retain null process metadata. Rollback application only,
-- retain these nullable columns and all saved conversation records.
ALTER TABLE "chat_messages" ADD COLUMN "request_key" VARCHAR(200), ADD COLUMN "request_hash" VARCHAR(64);
CREATE UNIQUE INDEX "chat_messages_session_id_request_key_key" ON "chat_messages"("session_id", "request_key");
