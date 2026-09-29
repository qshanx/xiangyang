-- Reserve the RAG namespace in the existing database (issue #728).
-- Table ownership, mappings, grants and search_path remain unchanged.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';
CREATE SCHEMA IF NOT EXISTS "rag";
COMMIT;
