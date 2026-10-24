-- Structured textbook artifacts retain their declared content type in the
-- version record. The three reviewed textbook types exceed the original
-- twenty-character limit; widening is backwards compatible and preserves
-- existing immutable versions unchanged.
ALTER TABLE "rag"."document_version_contents"
  ALTER COLUMN "content_type" TYPE VARCHAR(40);
