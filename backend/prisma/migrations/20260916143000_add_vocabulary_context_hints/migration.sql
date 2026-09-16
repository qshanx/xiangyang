ALTER TABLE "vocabulary_entries"
ADD COLUMN "context_hint_zh" TEXT;

UPDATE "vocabulary_entries"
SET "context_hint_zh" = "example_translation"
WHERE "context_hint_zh" IS NULL
  AND "example_translation" IS NOT NULL;

ALTER TABLE "vocabulary_attempts"
ADD COLUMN "hint_used" BOOLEAN NOT NULL DEFAULT false;
