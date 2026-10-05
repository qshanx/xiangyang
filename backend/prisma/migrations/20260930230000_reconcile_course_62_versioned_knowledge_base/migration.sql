-- Superseded by the live rag.* reconciliation migration. public.* is a frozen
-- snapshot after the RAG cutover, so retain this historical migration slot as
-- a no-op rather than attempting a forbidden legacy-table write.
SELECT 1;
