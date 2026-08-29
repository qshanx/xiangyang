-- Contract migration: run only in the declared maintenance window. The table
-- lock prevents a legacy writer from inserting a NULL sequence while existing
-- committed Evidence is deterministically backfilled by (created_at, id).
BEGIN;
LOCK TABLE "learning_evidence_records" IN ACCESS EXCLUSIVE MODE;
LOCK TABLE "learning_evidence_streams" IN ACCESS EXCLUSIVE MODE;

WITH ranked AS (
  SELECT "id", "learner_id", ROW_NUMBER() OVER (
    PARTITION BY "learner_id" ORDER BY "created_at" ASC, "id" ASC
  )::INTEGER AS sequence
  FROM "learning_evidence_records"
)
UPDATE "learning_evidence_records" evidence
SET "stream_sequence" = ranked.sequence
FROM ranked
WHERE evidence."id" = ranked."id";

INSERT INTO "learning_evidence_streams" ("learner_id", "next_sequence", "updated_at")
SELECT "learner_id", MAX("stream_sequence") + 1, CURRENT_TIMESTAMP
FROM "learning_evidence_records"
GROUP BY "learner_id"
ON CONFLICT ("learner_id") DO UPDATE
SET "next_sequence" = GREATEST("learning_evidence_streams"."next_sequence", EXCLUDED."next_sequence"),
    "updated_at" = CURRENT_TIMESTAMP;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "learning_evidence_records" WHERE "stream_sequence" IS NULL) THEN
    RAISE EXCEPTION 'learning evidence stream backfill left NULL stream_sequence';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "learning_evidence_records"
    GROUP BY "learner_id", "stream_sequence" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'learning evidence stream backfill produced duplicate sequence';
  END IF;
END $$;

ALTER TABLE "learning_evidence_records" ALTER COLUMN "stream_sequence" SET NOT NULL;
CREATE UNIQUE INDEX "learning_evidence_records_learner_id_stream_sequence_key"
ON "learning_evidence_records"("learner_id", "stream_sequence");
COMMIT;
