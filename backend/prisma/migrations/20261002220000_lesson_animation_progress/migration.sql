CREATE TABLE "public"."lesson_animation_progress" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "lesson_id" INTEGER NOT NULL,
  "catalog_version" VARCHAR(100) NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "current_clip_id" VARCHAR(30),
  "clips" JSONB NOT NULL DEFAULT '{}',
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "lesson_animation_progress_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "public"."lesson_animation_command_receipts" (
  "id" SERIAL NOT NULL,
  "progress_id" INTEGER NOT NULL,
  "command_id" VARCHAR(80) NOT NULL,
  "request_fingerprint" CHAR(64) NOT NULL,
  "response" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lesson_animation_command_receipts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "lesson_animation_progress_learner_id_lesson_id_catalog_version_key"
 ON "public"."lesson_animation_progress" ("learner_id", "lesson_id", "catalog_version");
CREATE UNIQUE INDEX "lesson_animation_command_receipts_progress_id_command_id_key"
 ON "public"."lesson_animation_command_receipts" ("progress_id", "command_id");
ALTER TABLE "public"."lesson_animation_progress" ADD CONSTRAINT "lesson_animation_progress_learner_id_fkey"
 FOREIGN KEY ("learner_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."lesson_animation_progress" ADD CONSTRAINT "lesson_animation_progress_lesson_id_fkey"
 FOREIGN KEY ("lesson_id") REFERENCES "public"."chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."lesson_animation_command_receipts" ADD CONSTRAINT "lesson_animation_command_receipts_progress_id_fkey"
 FOREIGN KEY ("progress_id") REFERENCES "public"."lesson_animation_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;
