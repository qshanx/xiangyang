DO $$ DECLARE t text; a record; seq regclass; seqname text; BEGIN
FOREACH t IN ARRAY ARRAY['textbooks','textbook_editions','knowledge_bases','curriculum_source_bundles','knowledge_documents','rag_rebuild_grants','knowledge_document_processing_jobs','document_version_source_reservations','document_version_write_receipts','knowledge_document_versions','document_version_sources','document_version_contents','document_version_blocks','document_version_chunks','document_outline_versions','document_section_versions','document_embedding_generations','document_embedding_vectors','document_version_retrieval_pointers','document_version_quality_reviews','document_version_backfill_audit_runs','document_version_backfill_audit_items','document_version_cleanup_audits','knowledge_chunks','document_contents','document_blocks','knowledge_embeddings','document_outlines','document_sections','knowledge_base_permissions','knowledge_base_instructions','knowledge_prompts','knowledge_prompt_versions'] LOOP

 EXECUTE format('CREATE TABLE rag.%I (LIKE public.%I INCLUDING ALL)',t,t);
 FOR a IN SELECT attname FROM pg_attribute WHERE attrelid=to_regclass(format('public.%I',t)) AND attnum>0 AND NOT attisdropped LOOP
  seq:=pg_get_serial_sequence(format('public.%I',t),a.attname)::regclass;
  IF seq IS NULL THEN CONTINUE; END IF;
  SELECT relname INTO seqname FROM pg_class WHERE oid=seq;
  EXECUTE format('CREATE SEQUENCE rag.%I',seqname);
  EXECUTE format('ALTER SEQUENCE rag.%I OWNED BY rag.%I.%I',seqname,t,a.attname);
  EXECUTE format('ALTER TABLE rag.%I ALTER COLUMN %I SET DEFAULT nextval(%L::regclass)',t,a.attname,format('rag.%I',seqname));
 END LOOP;
 EXECUTE format('INSERT INTO rag.%I SELECT * FROM public.%I',t,t);
 EXECUTE format('COMMENT ON TABLE rag.%I IS %L',t,'Stage 1 snapshot only: public remains authoritative.');
END LOOP;
END $$;
ALTER TABLE rag.knowledge_documents ADD CONSTRAINT snapshot_kb_fk FOREIGN KEY(knowledge_base_id) REFERENCES rag.knowledge_bases(id);
ALTER TABLE rag.knowledge_chunks ADD CONSTRAINT snapshot_doc_fk FOREIGN KEY(document_id) REFERENCES rag.knowledge_documents(id);
