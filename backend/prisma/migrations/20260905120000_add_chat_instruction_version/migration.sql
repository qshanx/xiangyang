-- Expand first: old application versions ignore this nullable column.
-- Keep the column when rolling back application code; do not discard bindings.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE "chat_sessions" ADD COLUMN "instruction_version_id" INTEGER;
ALTER TABLE "chat_sessions"
  ADD CONSTRAINT "chat_sessions_instruction_version_id_fkey"
  FOREIGN KEY ("instruction_version_id") REFERENCES "knowledge_prompt_versions"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
