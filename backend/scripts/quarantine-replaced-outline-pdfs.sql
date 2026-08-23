\set ON_ERROR_STOP on

BEGIN;

DO $guard$
DECLARE
  matched_count integer;
BEGIN
  SELECT COUNT(*) INTO matched_count
  FROM knowledge_documents
  WHERE (id, knowledge_base_id, file_hash) IN (
    (381, 44, '6d55c76eada2870779e5a69ba222ff728eaac27348d1e86e858a252642986bd6'),
    (384, 47, '3347f6ea0cc26c3ed43bdc84e1e7b3c2931aa6e32da90703b00777cba14b9140'),
    (387, 50, '892c5cc393253d44e835446806f085dc8c7f9b362b87b00a1bb6f18acdde0849'),
    (388, 52, 'ed8786e2eb07b38e34348c350d3340e4964ef50620ce3c268f1534d9c961960e')
  );

  IF matched_count <> 4 THEN
    RAISE EXCEPTION '拒绝隔离：服务器上的 4 份已知替代件与核验哈希不一致';
  END IF;
END
$guard$;

UPDATE knowledge_documents
SET quality_status = 3,
    chunk_status = 3,
    failure_reason = 'SOURCE_FILE_REPLACED_REUPLOAD_REQUIRED',
    quality_checked_at = NOW(),
    updated_at = NOW()
WHERE (id, knowledge_base_id, file_hash) IN (
  (381, 44, '6d55c76eada2870779e5a69ba222ff728eaac27348d1e86e858a252642986bd6'),
  (384, 47, '3347f6ea0cc26c3ed43bdc84e1e7b3c2931aa6e32da90703b00777cba14b9140'),
  (387, 50, '892c5cc393253d44e835446806f085dc8c7f9b362b87b00a1bb6f18acdde0849'),
  (388, 52, 'ed8786e2eb07b38e34348c350d3340e4964ef50620ce3c268f1534d9c961960e')
);

COMMIT;

