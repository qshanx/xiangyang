-- Run only during a maintenance window after a verified backup.
-- Keep public as a frozen, current snapshot; move live relation OIDs to rag so
-- inbound FKs, triggers, indexes, and owned sequences keep their identities.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '180s';
SET LOCAL search_path = pg_catalog;
DO $$ BEGIN
 IF current_setting('xiangyang.rag_cutover', true) IS DISTINCT FROM 'on' THEN
  RAISE EXCEPTION 'RAG cutover needs a maintenance window: set xiangyang.rag_cutover=on after stopping old application/workers and taking a backup';
 END IF;
END $$;
SELECT pg_advisory_xact_lock(728, 2);
CREATE TEMP TABLE rag_cutover_scope(name text PRIMARY KEY, live_oid oid, rows bigint) ON COMMIT DROP;
INSERT INTO rag_cutover_scope(name) VALUES
('textbooks'),
('textbook_editions'),
('knowledge_bases'),
('curriculum_source_bundles'),
('knowledge_documents'),
('rag_rebuild_grants'),
('knowledge_document_processing_jobs'),
('document_version_source_reservations'),
('document_version_write_receipts'),
('knowledge_document_versions'),
('document_version_sources'),
('document_version_contents'),
('document_version_blocks'),
('document_version_chunks'),
('document_outline_versions'),
('document_section_versions'),
('document_embedding_generations'),
('document_embedding_vectors'),
('document_version_retrieval_pointers'),
('document_version_quality_reviews'),
('document_version_backfill_audit_runs'),
('document_version_backfill_audit_items'),
('document_version_cleanup_audits'),
('knowledge_chunks'),
('document_contents'),
('document_blocks'),
('knowledge_embeddings'),
('document_outlines'),
('document_sections'),
('knowledge_base_permissions'),
('knowledge_base_instructions'),
('knowledge_prompts'),
('knowledge_prompt_versions');

CREATE SCHEMA IF NOT EXISTS rag;
CREATE SCHEMA _rag_cutover_stage;
DO $cutover$
DECLARE t record; a record; q record; f record; src regclass; dst regclass;
        seq regclass; seqname text; lastval bigint; called boolean; maxval bigint;
        names text; differs boolean; n bigint;
BEGIN
 -- All public writers/readers drain before taking the final copy. Lock order is stable.
 SELECT string_agg(format('public.%I', name), ', ' ORDER BY name) INTO names FROM rag_cutover_scope;
 EXECUTE 'LOCK TABLE ' || names || ' IN ACCESS EXCLUSIVE MODE';
 UPDATE rag_cutover_scope SET live_oid=to_regclass(format('public.%I',name));
 IF EXISTS (SELECT FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
   WHERE ns.nspname='rag' AND c.relkind IN ('r','p','v','m','f') AND c.relname NOT IN (SELECT name FROM rag_cutover_scope)) THEN
  RAISE EXCEPTION 'Unexpected rag relations: refuse cutover';
 END IF;
 FOR t IN SELECT * FROM rag_cutover_scope ORDER BY name LOOP
  src:=t.live_oid;
  IF EXISTS (SELECT FROM pg_trigger WHERE tgrelid=src AND tgname='rag_legacy_snapshot_read_only') THEN
   RAISE EXCEPTION 'Already activated: do not repeat cutover';
  END IF;
  IF EXISTS (SELECT FROM pg_class WHERE oid=src AND (relkind<>'r' OR relispartition OR relrowsecurity))
     OR EXISTS(SELECT FROM pg_attribute WHERE attrelid=src AND attnum>0 AND NOT attisdropped AND (attidentity<>'' OR attgenerated<>'')) THEN
   RAISE EXCEPTION 'Unsupported source structure: %',t.name;
  END IF;
  dst:=to_regclass(format('rag.%I',t.name));
  IF dst IS NOT NULL THEN
   IF coalesce(obj_description(dst,'pg_class'),'') NOT LIKE 'Stage 1 snapshot only:%' THEN
    RAISE EXCEPTION 'rag.% is not the approved stage 1 snapshot',t.name;
   END IF;
   IF EXISTS(SELECT FROM pg_trigger WHERE tgrelid=dst AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Active trigger on snapshot %',t.name;
   END IF;
   -- Reject drift before TRUNCATE. All columns/defaults/types must still match.
   IF EXISTS ((SELECT attname,atttypid,atttypmod,attnotnull FROM pg_attribute WHERE attrelid=src AND attnum>0 AND NOT attisdropped
      EXCEPT SELECT attname,atttypid,atttypmod,attnotnull FROM pg_attribute WHERE attrelid=dst AND attnum>0 AND NOT attisdropped)
      UNION ALL (SELECT attname,atttypid,atttypmod,attnotnull FROM pg_attribute WHERE attrelid=dst AND attnum>0 AND NOT attisdropped
      EXCEPT SELECT attname,atttypid,atttypmod,attnotnull FROM pg_attribute WHERE attrelid=src AND attnum>0 AND NOT attisdropped)) THEN
    RAISE EXCEPTION 'Stage 1 column drift for %',t.name;
   END IF;
  ELSE
   EXECUTE format('CREATE TABLE rag.%I (LIKE public.%I INCLUDING ALL)',t.name,t.name);
   -- Fresh installations need an independent sequence for each frozen copy.
   FOR a IN SELECT attname FROM pg_attribute WHERE attrelid=src AND attnum>0 AND NOT attisdropped LOOP
    seq:=pg_get_serial_sequence(src::text,a.attname)::regclass;
    IF seq IS NULL THEN CONTINUE; END IF;
    SELECT c.relname INTO seqname FROM pg_class c WHERE c.oid=seq;
    SELECT * INTO q FROM pg_sequence WHERE seqrelid=seq;
    EXECUTE format('CREATE SEQUENCE rag.%I AS %s INCREMENT %s MINVALUE %s MAXVALUE %s START %s CACHE %s %s',seqname,format_type(q.seqtypid,NULL),q.seqincrement,q.seqmin,q.seqmax,q.seqstart,q.seqcache,CASE WHEN q.seqcycle THEN 'CYCLE' ELSE 'NO CYCLE' END);
    EXECUTE format('ALTER SEQUENCE rag.%I OWNED BY rag.%I.%I',seqname,t.name,a.attname);
    EXECUTE format('ALTER TABLE rag.%I ALTER COLUMN %I SET DEFAULT nextval(%L::regclass)',t.name,a.attname,format('rag.%I',seqname));
   END LOOP;
  END IF;
 END LOOP;
 -- Only overwrite the explicitly marked, dormant rag snapshot, never public.
 -- No CASCADE: unexpected incoming references cause a transaction rollback.
 SELECT string_agg(format('rag.%I',name),', ' ORDER BY name) INTO names FROM rag_cutover_scope;
 EXECUTE 'TRUNCATE TABLE ' || names;
 -- Snapshot FKs must not make the refill depend on insertion order/cycles.
 FOR f IN SELECT c.conrelid::regclass AS rel,c.conname FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid
  JOIN pg_namespace ns ON ns.oid=r.relnamespace WHERE ns.nspname='rag' AND c.contype='f' LOOP
  EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',f.rel,f.conname);
 END LOOP;
 FOR t IN SELECT * FROM rag_cutover_scope ORDER BY name LOOP
  SELECT string_agg(quote_ident(attname),', ' ORDER BY attnum) INTO names FROM pg_attribute WHERE attrelid=t.live_oid AND attnum>0 AND NOT attisdropped;
  EXECUTE format('INSERT INTO rag.%I (%s) SELECT %s FROM public.%I',t.name,names,names,t.name);
  EXECUTE format('SELECT count(*) FROM public.%I',t.name) INTO n;
  UPDATE rag_cutover_scope SET rows=n WHERE name=t.name;
  EXECUTE format('SELECT EXISTS ((SELECT to_jsonb(s) FROM public.%I s EXCEPT ALL SELECT to_jsonb(d) FROM rag.%I d) UNION ALL (SELECT to_jsonb(d) FROM rag.%I d EXCEPT ALL SELECT to_jsonb(s) FROM public.%I s))',t.name,t.name,t.name,t.name) INTO differs;
  IF differs THEN RAISE EXCEPTION 'Snapshot mismatch: %',t.name; END IF;
  FOR a IN SELECT attname FROM pg_attribute WHERE attrelid=t.live_oid AND attnum>0 AND NOT attisdropped LOOP
   seq:=pg_get_serial_sequence(format('public.%I',t.name),a.attname)::regclass;
   IF seq IS NULL THEN CONTINUE; END IF;
   dst:=pg_get_serial_sequence(format('rag.%I',t.name),a.attname)::regclass;
   IF dst IS NULL OR dst=seq THEN RAISE EXCEPTION 'Snapshot sequence is not independent: %',t.name; END IF;
   EXECUTE format('SELECT last_value,is_called FROM %s',seq) INTO lastval,called;
   EXECUTE format('SELECT max(%I) FROM public.%I',a.attname,t.name) INTO maxval;
   -- ALTER SEQUENCE RESTART is transactional; setval is not.
   SELECT * INTO q FROM pg_sequence WHERE seqrelid=seq;
   IF q.seqincrement<>1 THEN RAISE EXCEPTION 'Non-unit sequence: %',seq; END IF;
   EXECUTE format('ALTER SEQUENCE %s RESTART WITH %s',seq,greatest(lastval+CASE WHEN called THEN 1 ELSE 0 END,coalesce(maxval+1,q.seqstart)));
   EXECUTE format('ALTER SEQUENCE %s RESTART WITH %s',dst,greatest(lastval+CASE WHEN called THEN 1 ELSE 0 END,coalesce(maxval+1,q.seqstart)));
  END LOOP;
 END LOOP;
 -- Use a transient namespace to avoid all table/index/sequence name collisions.
 FOR t IN SELECT name FROM rag_cutover_scope ORDER BY name LOOP
  EXECUTE format('ALTER TABLE rag.%I SET SCHEMA _rag_cutover_stage',t.name);
 END LOOP;
 FOR t IN SELECT name FROM rag_cutover_scope ORDER BY name LOOP
  EXECUTE format('ALTER TABLE public.%I SET SCHEMA rag',t.name);
 END LOOP;
 FOR t IN SELECT name FROM rag_cutover_scope ORDER BY name LOOP
  EXECUTE format('ALTER TABLE _rag_cutover_stage.%I SET SCHEMA public',t.name);
  EXECUTE format('COMMENT ON TABLE public.%I IS %L',t.name,'Frozen pre-cutover snapshot; live data is in rag. Do not delete before user acceptance.');
 END LOOP;
 -- Trigger bodies resolve SQL at runtime, unlike FKs which follow relation OIDs.
 -- Qualify the function search path for every public trigger function that reads
 -- one of these tables, including course binding and question evidence guards.
 FOR f IN SELECT DISTINCT p.oid,p.proname,pg_get_function_identity_arguments(p.oid) args,p.prosrc
 FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace
 WHERE ns.nspname='public' AND p.prorettype='trigger'::regtype
 AND (EXISTS(SELECT FROM pg_trigger tr JOIN rag_cutover_scope sc ON sc.live_oid=tr.tgrelid WHERE tr.tgfoid=p.oid)
   OR EXISTS(SELECT FROM rag_cutover_scope sc WHERE p.prosrc ~ ('\m'||sc.name||'\M'))) LOOP
  IF EXISTS(SELECT FROM rag_cutover_scope sc WHERE f.prosrc ~ ('"?public"?\."?'||sc.name||'\M')) THEN
   RAISE EXCEPTION 'Explicit public reference in trigger function %, needs review',f.proname;
  END IF;
  EXECUTE format('ALTER FUNCTION public.%I(%s) SET search_path = pg_catalog, rag, public, pg_temp',f.proname,f.args);
 END LOOP;
 IF EXISTS(SELECT FROM rag_cutover_scope WHERE live_oid<>to_regclass(format('rag.%I',name))::oid) THEN
  RAISE EXCEPTION 'Live relation identity changed';
 END IF;
END
$cutover$;
DROP SCHEMA _rag_cutover_stage;
CREATE FUNCTION public.rag_legacy_snapshot_reject_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'public.% is a frozen migration snapshot; use rag.%',TG_TABLE_NAME,TG_TABLE_NAME; END;
$$;
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT name FROM rag_cutover_scope ORDER BY name LOOP
  EXECUTE format('CREATE TRIGGER rag_legacy_snapshot_read_only BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION public.rag_legacy_snapshot_reject_write()',t.name);
 END LOOP;
END $$;
SELECT name,rows FROM rag_cutover_scope ORDER BY name;
COMMIT;
