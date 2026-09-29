BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '10s';
CREATE TABLE "read_aloud_audio" (
  "cache_key" CHAR(64) NOT NULL PRIMARY KEY,
  "owner_id" INTEGER NOT NULL,
  "object_key" VARCHAR(100) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ready',
  "content_type" VARCHAR(100) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "sha256" CHAR(64) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "read_aloud_audio_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "read_aloud_audio_object_key_key" ON "read_aloud_audio"("object_key");
CREATE INDEX "read_aloud_audio_expires_at_idx" ON "read_aloud_audio"("expires_at");
CREATE INDEX "read_aloud_audio_owner_id_idx" ON "read_aloud_audio"("owner_id");
COMMIT;
