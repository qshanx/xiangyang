-- #110 private OCR page-block foundation. No existing PaperAssessment attempt,
-- item, revision, Evidence, or Outbox table is changed by this migration.
ALTER TABLE "reviewed_whole_paper_attempts"
  ADD COLUMN "ocr_generation" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "reviewed_whole_paper_attempts_ocr_generation_ck" CHECK ("ocr_generation" >= 0);

CREATE TABLE "reviewed_whole_paper_ocr_page_blocks" (
  "id" SERIAL NOT NULL,
  "attempt_id" INTEGER NOT NULL,
  "privacy_owner_ref" VARCHAR(100) NOT NULL,
  "ocr_generation" INTEGER NOT NULL,
  "page_number" INTEGER NOT NULL,
  "block_ref" VARCHAR(100) NOT NULL,
  "normalized_text" TEXT NOT NULL,
  "normalized_text_hash" CHAR(64) NOT NULL,
  "segmentation_input_hash" CHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reviewed_whole_paper_ocr_page_blocks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviewed_whole_paper_ocr_page_blocks_attempt_owner_fkey" FOREIGN KEY ("attempt_id", "privacy_owner_ref") REFERENCES "reviewed_whole_paper_attempts"("id", "privacy_owner_ref") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reviewed_whole_paper_ocr_page_blocks_owner_ck" CHECK ("privacy_owner_ref" ~ '^teacher:[1-9][0-9]*$'),
  CONSTRAINT "reviewed_whole_paper_ocr_page_blocks_generation_ck" CHECK ("ocr_generation" > 0),
  CONSTRAINT "reviewed_whole_paper_ocr_page_blocks_page_ck" CHECK ("page_number" BETWEEN 1 AND 30),
  CONSTRAINT "reviewed_whole_paper_ocr_page_blocks_ref_ck" CHECK ("block_ref" ~ '^reviewed-whole-paper-block:[a-f0-9]{64}$'),
  CONSTRAINT "reviewed_whole_paper_ocr_page_blocks_hash_ck" CHECK ("normalized_text_hash" ~ '^[a-f0-9]{64}$' AND "segmentation_input_hash" ~ '^[a-f0-9]{64}$')
);

CREATE UNIQUE INDEX "reviewed_whole_paper_ocr_page_blocks_attempt_generation_page_key" ON "reviewed_whole_paper_ocr_page_blocks"("attempt_id", "ocr_generation", "page_number");
CREATE UNIQUE INDEX "reviewed_whole_paper_ocr_page_blocks_attempt_generation_ref_key" ON "reviewed_whole_paper_ocr_page_blocks"("attempt_id", "ocr_generation", "block_ref");
CREATE INDEX "reviewed_whole_paper_ocr_page_blocks_attempt_generation_page_idx" ON "reviewed_whole_paper_ocr_page_blocks"("attempt_id", "ocr_generation", "page_number");
