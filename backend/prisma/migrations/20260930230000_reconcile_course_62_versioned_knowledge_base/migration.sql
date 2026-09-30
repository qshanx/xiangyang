-- Course 62's production textbook is knowledge base 51. Reconcile only this
-- reviewed import: it updates no other library and succeeds only when every
-- non-failed root already has a ready, retrieval-ready version.
WITH eligible_roots AS (
  SELECT "id", "current_ready_version_id"
  FROM "knowledge_documents"
  WHERE "knowledge_base_id" = 51
    AND "quality_status" <> 3
),
ready_roots AS (
  SELECT roots."id", versions."id" AS "version_id", versions."source_file_size_bytes"
  FROM eligible_roots roots
  JOIN "knowledge_document_versions" versions
    ON versions."id" = roots."current_ready_version_id"
   AND versions."document_id" = roots."id"
   AND versions."status" = 'ready'
  WHERE versions."retrieval_mode" = 'lexical'
     OR EXISTS (
       SELECT 1
       FROM "document_version_retrieval_pointers" pointers
       WHERE pointers."document_version_id" = versions."id"
     )
),
root_stats AS (
  SELECT roots."id", roots."source_file_size_bytes", COUNT(chunks."id")::INTEGER AS "chunk_count"
  FROM ready_roots roots
  LEFT JOIN "document_version_chunks" chunks ON chunks."document_version_id" = roots."version_id"
  GROUP BY roots."id", roots."source_file_size_bytes"
)
UPDATE "knowledge_bases" bases
SET
  "total_chunks" = (SELECT COALESCE(SUM("chunk_count"), 0)::INTEGER FROM root_stats),
  "total_size_bytes" = (SELECT COALESCE(SUM("source_file_size_bytes"), 0)::BIGINT FROM root_stats),
  "parse_status" = 2,
  "embedding_status" = 2,
  "updated_at" = CURRENT_TIMESTAMP
WHERE bases."id" = 51
  AND (SELECT COUNT(*) FROM eligible_roots) > 0
  AND (SELECT COUNT(*) FROM eligible_roots) = (SELECT COUNT(*) FROM ready_roots)
  AND (SELECT COALESCE(SUM("chunk_count"), 0) FROM root_stats) > 0;
