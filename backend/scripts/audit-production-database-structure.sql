-- Read-only metadata audit. Run through the existing approved production connection.
-- Contains no queries for credentials, documents, chat content, or student rows.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '3s';

SELECT current_database() AS database_name, current_user AS database_role,
       current_setting('server_version') AS server_version,
       pg_is_in_recovery() AS is_replica;

SELECT c.relname AS table_name, a.attname AS column_name,
       format_type(a.atttypid, a.atttypmod) AS data_type, a.attnotnull AS required
FROM pg_catalog.pg_attribute a
JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND a.attnum > 0 AND NOT a.attisdropped
  AND ((c.relname = 'chat_sessions' AND a.attname = 'instruction_version_id')
    OR (c.relname = 'learning_event_outbox' AND a.attname IN ('status', 'attempts', 'available_at', 'parked_at', 'park_reason'))
    OR (c.relname = 'learning_evidence_records' AND a.attname = 'stream_sequence'))
ORDER BY c.relname, a.attnum;

SELECT c.relname AS table_name, t.tgname AS trigger_name, t.tgenabled AS enabled
FROM pg_catalog.pg_trigger t
JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND NOT t.tgisinternal
ORDER BY c.relname, t.tgname;

SELECT c.relname AS table_name, con.conname AS constraint_name,
       con.convalidated AS validated, pg_get_constraintdef(con.oid) AS definition
FROM pg_catalog.pg_constraint con
JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('chat_sessions', 'learning_evidence_records', 'course_content_scope_bindings')
ORDER BY c.relname, con.conname;

SELECT tablename, indexname, indexdef
FROM pg_catalog.pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('learning_event_outbox', 'course_content_scope_bindings')
ORDER BY tablename, indexname;

SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS migration_history_exists;
COMMIT;
