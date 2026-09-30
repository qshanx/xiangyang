-- The RAG cutover keeps public.* as a read-only snapshot and serves live
-- textbook data from rag.*. The preceding compatibility migration was
-- intentionally zero-write against the snapshot; reconcile the live #51 only.
WITH usable_roots AS (
  SELECT "id", "file_size_bytes", "total_chunks"
  FROM rag."knowledge_documents"
  WHERE "knowledge_base_id" = 51
    AND "quality_status" <> 3
    AND "chunk_status" = 2
    AND "total_chunks" > 0
),
non_failed_roots AS (
  SELECT "id"
  FROM rag."knowledge_documents"
  WHERE "knowledge_base_id" = 51
    AND "quality_status" <> 3
)
UPDATE rag."knowledge_bases" bases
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
