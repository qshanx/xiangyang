-- Knowledge base 51 is the textbook bound to course 62. Its two reviewed JSON
-- roots were parsed by the legacy chunk pipeline before versioned retrieval
-- pointers existed; do not make students wait on a pointer that is irrelevant
-- to the legacy query path. Failed scanned-PDF roots remain excluded.
WITH usable_roots AS (
  SELECT "id", "file_size_bytes", "total_chunks"
  FROM "knowledge_documents"
  WHERE "knowledge_base_id" = 51
    AND "quality_status" <> 3
    AND "chunk_status" = 2
    AND "total_chunks" > 0
),
non_failed_roots AS (
  SELECT "id"
  FROM "knowledge_documents"
  WHERE "knowledge_base_id" = 51
    AND "quality_status" <> 3
)
UPDATE "knowledge_bases" bases
SET
  "total_chunks" = (SELECT COALESCE(SUM("total_chunks"), 0)::INTEGER FROM usable_roots),
  "total_size_bytes" = (SELECT COALESCE(SUM("file_size_bytes"), 0)::BIGINT FROM usable_roots),
  "parse_status" = 2,
  "embedding_status" = 2,
  "updated_at" = CURRENT_TIMESTAMP
WHERE bases."id" = 51
  AND (SELECT COUNT(*) FROM non_failed_roots) > 0
  AND (SELECT COUNT(*) FROM non_failed_roots) = (SELECT COUNT(*) FROM usable_roots)
  AND (SELECT COALESCE(SUM("total_chunks"), 0) FROM usable_roots) > 0;
