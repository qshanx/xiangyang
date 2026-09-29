-- Fail closed if the SQL-only protections were lost (db push cannot provide these).
DO $$
DECLARE n integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'rag') THEN
    RAISE EXCEPTION 'rag namespace missing';
  END IF;
  IF to_regclass('public.knowledge_documents') IS NULL OR
     to_regclass('rag.knowledge_documents') IS NULL THEN
    RAISE EXCEPTION 'cutover must retain public snapshot and create live rag table';
  END IF;
  SELECT count(*) INTO n FROM pg_trigger
    WHERE NOT tgisinternal
      AND tgrelid IN (SELECT c.oid FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='rag')
      AND tgname IN (
      'document_version_immutable_guard', 'document_embedding_generation_immutable_guard',
      'document_version_source_immutable_guard', 'document_version_content_immutable_guard',
      'document_version_block_immutable_guard', 'document_version_chunk_immutable_guard',
      'document_outline_version_immutable_guard', 'document_section_version_immutable_guard',
      'document_embedding_vector_immutable_guard', 'knowledge_document_ready_pointer_guard',
      'document_version_retrieval_pointer_guard');
  IF n <> 11 THEN RAISE EXCEPTION 'missing RAG guards: %/11', n; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
    WHERE conrelid = 'rag.knowledge_documents'::regclass
      AND conname = 'knowledge_documents_ready_pointer_fkey' AND contype = 'f') THEN
    RAISE EXCEPTION 'same-root ready-pointer FK missing';
  END IF;
  IF EXISTS (SELECT 1 FROM _prisma_migrations WHERE finished_at IS NULL) THEN
    RAISE EXCEPTION 'unfinished migration';
  END IF;
END $$;
SELECT current_setting('server_version') AS postgres_version;
SELECT count(*) AS completed_migrations FROM _prisma_migrations;
SELECT schemaname, count(*) AS tables FROM pg_tables
 WHERE schemaname IN ('public','rag') GROUP BY schemaname ORDER BY schemaname;
SELECT c.relname, t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
 WHERE NOT t.tgisinternal ORDER BY c.relname, t.tgname;
