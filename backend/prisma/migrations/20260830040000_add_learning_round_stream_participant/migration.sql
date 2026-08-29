-- #73: bind durable V1 round streams to their canonical V1 conversation.
-- Existing pre-participant receipts cannot be safely mapped to a session, so
-- they are deliberately invalidated rather than being replayable orphans.
ALTER TABLE "learning_round_stream_attempts"
  ADD COLUMN "conversation_ref" VARCHAR(100),
  ADD COLUMN "chat_session_id" INTEGER,
  ADD COLUMN "replay_status" VARCHAR(20) NOT NULL DEFAULT 'replayable';

UPDATE "learning_round_stream_attempts"
SET "conversation_ref" = 'invalidated:legacy:' || "id",
    "replay_status" = 'invalidated',
    "state" = CASE WHEN "state" = 'claimed' THEN 'failed' ELSE "state" END
WHERE "conversation_ref" IS NULL;

ALTER TABLE "learning_round_stream_attempts"
  ALTER COLUMN "conversation_ref" SET NOT NULL,
  ADD CONSTRAINT "learning_round_stream_attempts_replay_status_check"
    CHECK ("replay_status" IN ('replayable', 'invalidated')),
  ADD CONSTRAINT "learning_round_stream_attempts_chat_session_id_fkey"
    FOREIGN KEY ("chat_session_id") REFERENCES "chat_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "learning_round_stream_attempts_chat_session_id_replay_status_idx"
  ON "learning_round_stream_attempts"("chat_session_id", "replay_status");

ALTER TABLE "learning_round_stream_journal" ADD COLUMN "attempt_id" INTEGER;
UPDATE "learning_round_stream_journal" AS journal
SET "attempt_id" = attempt."id"
FROM "learning_round_stream_attempts" AS attempt
WHERE attempt."round_id" = journal."round_id"
  AND attempt."idempotency_key" = journal."idempotency_key";
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "learning_round_stream_journal" WHERE "attempt_id" IS NULL) THEN
    RAISE EXCEPTION 'learning_round_stream_journal contains a row without its unique round/idempotency attempt receipt';
  END IF;
END $$;
ALTER TABLE "learning_round_stream_journal"
  ALTER COLUMN "attempt_id" SET NOT NULL,
  ADD CONSTRAINT "learning_round_stream_journal_attempt_id_fkey"
    FOREIGN KEY ("attempt_id") REFERENCES "learning_round_stream_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
