-- Content versions get a stable textbook-word identity. The preflight is
-- deliberately fail-closed: a duplicate historical version number means we
-- cannot safely infer a version family from legacy rows.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "vocabulary_entries"
    GROUP BY "grade", "edition", "volume", "unit_code", "word", "version"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'vocabulary version migration blocked: duplicate legacy version numbers require manual mapping';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "vocabulary_learning_states" AS state
    JOIN "vocabulary_entries" AS entry ON entry."id" = state."entry_id"
    GROUP BY state."learner_id", entry."grade", entry."edition", entry."volume", entry."unit_code", entry."word"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'vocabulary version migration blocked: one learner has multiple legacy progress rows for a version family';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "vocabulary_learning_round_tasks" AS task
    JOIN "vocabulary_learning_rounds" AS round ON round."id" = task."round_id"
    JOIN "vocabulary_entries" AS entry ON entry."id" = task."entry_id"
    WHERE round."status" = 'active'
    GROUP BY task."round_id", entry."grade", entry."edition", entry."volume", entry."unit_code", entry."word"
    HAVING COUNT(DISTINCT task."entry_id") > 1
  ) THEN
    RAISE EXCEPTION 'vocabulary version migration blocked: one active round uses multiple versions of a word; manual mapping required';
  END IF;
END $$;

CREATE TABLE "vocabulary_words" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "identity_key" CHAR(64) NOT NULL,
  "grade" VARCHAR(50) NOT NULL,
  "edition" VARCHAR(100) NOT NULL,
  "volume" VARCHAR(50) NOT NULL,
  "unit_code" VARCHAR(100) NOT NULL,
  "word" VARCHAR(150) NOT NULL,
  "current_entry_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vocabulary_words_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_words_identity_key_key" UNIQUE ("identity_key"),
  CONSTRAINT "vocabulary_words_current_entry_id_key" UNIQUE ("current_entry_id")
);
CREATE INDEX "vocabulary_words_scope_idx" ON "vocabulary_words"("grade", "edition", "volume", "unit_code");

ALTER TABLE "vocabulary_entries" ADD COLUMN "word_id" UUID;
ALTER TABLE "vocabulary_entries" ADD COLUMN "is_current" BOOLEAN NOT NULL DEFAULT false;

INSERT INTO "vocabulary_words" ("identity_key", "grade", "edition", "volume", "unit_code", "word")
SELECT
  -- Match JSON.stringify used by the service and seed scripts, including
  -- string escaping but without PostgreSQL's default spaces between items.
  encode(digest('[' || to_json("grade")::text || ',' || to_json("edition")::text
    || ',' || to_json("volume")::text || ',' || to_json("unit_code")::text
    || ',' || to_json("word")::text || ']', 'sha256'), 'hex'),
  "grade", "edition", "volume", "unit_code", "word"
FROM "vocabulary_entries"
GROUP BY "grade", "edition", "volume", "unit_code", "word";

UPDATE "vocabulary_entries" AS entry
SET "word_id" = word."id"
FROM "vocabulary_words" AS word
WHERE word."grade" = entry."grade"
  AND word."edition" = entry."edition"
  AND word."volume" = entry."volume"
  AND word."unit_code" = entry."unit_code"
  AND word."word" = entry."word";

ALTER TABLE "vocabulary_entries" ALTER COLUMN "word_id" SET NOT NULL;
ALTER TABLE "vocabulary_entries"
  ADD CONSTRAINT "vocabulary_entries_word_id_fkey"
  FOREIGN KEY ("word_id") REFERENCES "vocabulary_words"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "vocabulary_entries_word_version_key" ON "vocabulary_entries"("word_id", "version");
CREATE INDEX "vocabulary_entries_word_current_idx" ON "vocabulary_entries"("word_id", "is_current");

WITH current_versions AS (
  SELECT DISTINCT ON ("word_id") "word_id", "id"
  FROM "vocabulary_entries"
  WHERE "status" = 'published'
  ORDER BY "word_id", "version" DESC, "created_at" DESC
)
UPDATE "vocabulary_entries" AS entry
SET "is_current" = true
FROM current_versions AS current
WHERE entry."id" = current."id";

UPDATE "vocabulary_words" AS word
SET "current_entry_id" = entry."id", "updated_at" = CURRENT_TIMESTAMP
FROM "vocabulary_entries" AS entry
WHERE entry."word_id" = word."id" AND entry."is_current" = true;

ALTER TABLE "vocabulary_words"
  ADD CONSTRAINT "vocabulary_words_current_entry_id_fkey"
  FOREIGN KEY ("current_entry_id") REFERENCES "vocabulary_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "vocabulary_entries_one_current_per_word_key"
  ON "vocabulary_entries"("word_id") WHERE "is_current" = true;

CREATE TABLE "vocabulary_learning_round_contents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "round_id" UUID NOT NULL,
  "word_id" UUID NOT NULL,
  "entry_id" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vocabulary_learning_round_contents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_learning_round_contents_round_word_key" UNIQUE ("round_id", "word_id"),
  CONSTRAINT "vocabulary_learning_round_contents_round_fkey" FOREIGN KEY ("round_id") REFERENCES "vocabulary_learning_rounds"("id") ON DELETE CASCADE,
  CONSTRAINT "vocabulary_learning_round_contents_word_fkey" FOREIGN KEY ("word_id") REFERENCES "vocabulary_words"("id") ON DELETE RESTRICT,
  CONSTRAINT "vocabulary_learning_round_contents_entry_fkey" FOREIGN KEY ("entry_id") REFERENCES "vocabulary_entries"("id") ON DELETE RESTRICT
);
CREATE INDEX "vocabulary_learning_round_contents_round_entry_idx" ON "vocabulary_learning_round_contents"("round_id", "entry_id");

-- Existing active rounds did not have a snapshot. Freeze the versions that
-- were current at upgrade, then keep each already-created task's exact entry.
INSERT INTO "vocabulary_learning_round_contents" ("round_id", "word_id", "entry_id")
SELECT round."id", entry."word_id", entry."id"
FROM "vocabulary_learning_rounds" AS round
JOIN "vocabulary_entries" AS entry
  ON entry."grade" = round."grade"
 AND entry."edition" = round."edition"
 AND entry."volume" = round."volume"
 AND entry."is_current" = true
WHERE round."status" = 'active'
ON CONFLICT ("round_id", "word_id") DO NOTHING;

INSERT INTO "vocabulary_learning_round_contents" ("round_id", "word_id", "entry_id")
-- Multiple directions can reference the same immutable entry. Upsert it once.
SELECT DISTINCT task."round_id", entry."word_id", task."entry_id"
FROM "vocabulary_learning_round_tasks" AS task
JOIN "vocabulary_learning_rounds" AS round ON round."id" = task."round_id"
JOIN "vocabulary_entries" AS entry ON entry."id" = task."entry_id"
WHERE round."status" = 'active'
ON CONFLICT ("round_id", "word_id") DO UPDATE SET "entry_id" = EXCLUDED."entry_id";

CREATE TABLE "vocabulary_content_invalidations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "entry_id" UUID NOT NULL,
  "direction" VARCHAR(32),
  "reason" VARCHAR(500) NOT NULL,
  "actor_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vocabulary_content_invalidations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_content_invalidations_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "vocabulary_content_invalidations_entry_fkey" FOREIGN KEY ("entry_id") REFERENCES "vocabulary_entries"("id") ON DELETE RESTRICT,
  CONSTRAINT "vocabulary_content_invalidations_actor_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE INDEX "vocabulary_content_invalidations_entry_direction_idx" ON "vocabulary_content_invalidations"("entry_id", "direction", "created_at");
