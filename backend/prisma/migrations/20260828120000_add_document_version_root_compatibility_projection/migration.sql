-- #107: a building generation stores the exact legacy-root compatibility
-- projection it was compiled with.  It remains nullable until artifacts are
-- written so begin/resume can preserve the #106 building lifecycle.
ALTER TABLE "knowledge_document_versions"
  ADD COLUMN "root_compatibility_projection" JSONB;
