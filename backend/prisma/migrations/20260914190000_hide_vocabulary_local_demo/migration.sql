-- The local acceptance fixture was accidentally published with the first
-- vocabulary catalog. Keep it recoverable for administrators, but never
-- expose it as student learning content.
UPDATE "vocabulary_entries"
SET "status" = 'draft', "published_at" = NULL
WHERE "grade" = '七年级'
  AND "edition" = '人教版（本机样例）'
  AND "volume" = '上册'
  AND "unit_code" = 'LOCAL-DEMO'
  AND "status" = 'published';
