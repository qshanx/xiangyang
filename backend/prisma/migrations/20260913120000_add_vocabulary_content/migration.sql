-- Prepared locally, not applied. One content table; no learner state or existing-table changes.
CREATE TABLE "vocabulary_entries" (
  "id" UUID NOT NULL,
  "grade" VARCHAR(50) NOT NULL,
  "edition" VARCHAR(100) NOT NULL,
  "volume" VARCHAR(50) NOT NULL,
  "unit_code" VARCHAR(100) NOT NULL,
  "unit_title" VARCHAR(200) NOT NULL,
  "sort_order" INTEGER NOT NULL CHECK ("sort_order" >= 0),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "status" VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK ("status" IN ('draft','published','retired')),
  "published_at" TIMESTAMP(3),
  "word" VARCHAR(150) NOT NULL,
  "part_of_speech" VARCHAR(50) NOT NULL,
  "meaning" VARCHAR(500) NOT NULL,
  "phonetic" VARCHAR(150),
  "example" TEXT NOT NULL,
  "example_translation" TEXT,
  "accepted_english" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "accepted_chinese" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "word_audio_ref" VARCHAR(500),
  "example_audio_ref" VARCHAR(500),
  "accent" VARCHAR(20),
  "source_note" TEXT NOT NULL,
  "content_hash" CHAR(64) NOT NULL CHECK ("content_hash" ~ '^[a-f0-9]{64}$'),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vocabulary_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "vocabulary_entries_publication_check" CHECK ("status" <> 'published' OR "published_at" IS NOT NULL)
);
CREATE UNIQUE INDEX "vocabulary_entries_content_hash_key" ON "vocabulary_entries"("content_hash");
CREATE INDEX "vocabulary_entries_word_idx" ON "vocabulary_entries"("word");
CREATE INDEX "vocabulary_entries_scope_idx" ON "vocabulary_entries"("status", "grade", "edition", "volume", "version", "unit_code", "sort_order");
