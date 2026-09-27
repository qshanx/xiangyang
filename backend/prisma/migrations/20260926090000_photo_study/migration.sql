CREATE TABLE "public"."photo_study_batches" (
  "id" UUID NOT NULL, "user_id" INTEGER NOT NULL, "mode" VARCHAR(20) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'draft', "revision" INTEGER NOT NULL DEFAULT 1,
  "target_notebook_id" INTEGER, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "photo_study_batches_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "public"."photo_study_pages" (
  "id" UUID NOT NULL, "batch_id" UUID NOT NULL, "upload_key" VARCHAR(80) NOT NULL,
  "sha256" CHAR(64) NOT NULL, "mime_type" VARCHAR(30) NOT NULL, "data" BYTEA NOT NULL,
  "width" INTEGER NOT NULL, "height" INTEGER NOT NULL, "order" INTEGER NOT NULL,
  CONSTRAINT "photo_study_pages_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "public"."photo_study_candidates" (
  "id" UUID NOT NULL, "batch_id" UUID NOT NULL, "revision" INTEGER NOT NULL DEFAULT 1,
  "regions" JSONB NOT NULL, "selected" BOOLEAN NOT NULL DEFAULT true,
  "status" VARCHAR(20) NOT NULL DEFAULT 'located', "card" JSONB, "solution" JSONB,
  "wrong_question_id" INTEGER, "error" TEXT,
  CONSTRAINT "photo_study_candidates_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "public"."photo_study_sessions" (
  "id" UUID NOT NULL, "user_id" INTEGER NOT NULL, "candidate_id" UUID NOT NULL,
  "coaching_state" JSONB NOT NULL, "revision" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "photo_study_sessions_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "public"."photo_study_receipts" (
  "id" UUID NOT NULL, "user_id" INTEGER NOT NULL, "operation" VARCHAR(100) NOT NULL,
  "request_id" VARCHAR(80) NOT NULL, "fingerprint" CHAR(64) NOT NULL, "result" JSONB NOT NULL,
  CONSTRAINT "photo_study_receipts_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "public"."photo_study_coaching_images" (
  "id" SERIAL NOT NULL, "session_id" UUID NOT NULL, "mime_type" VARCHAR(30) NOT NULL,
  "data" BYTEA NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "photo_study_coaching_images_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "photo_study_batches_user_id_status_updated_at_idx" ON "public"."photo_study_batches"("user_id", "status", "updated_at");
CREATE UNIQUE INDEX "photo_study_pages_batch_id_upload_key_key" ON "public"."photo_study_pages"("batch_id", "upload_key");
CREATE UNIQUE INDEX "photo_study_candidates_wrong_question_id_key" ON "public"."photo_study_candidates"("wrong_question_id");
CREATE INDEX "photo_study_candidates_batch_id_idx" ON "public"."photo_study_candidates"("batch_id");
CREATE UNIQUE INDEX "photo_study_sessions_candidate_id_key" ON "public"."photo_study_sessions"("candidate_id");
CREATE INDEX "photo_study_sessions_user_id_idx" ON "public"."photo_study_sessions"("user_id");
CREATE UNIQUE INDEX "photo_study_receipts_user_id_operation_request_id_key" ON "public"."photo_study_receipts"("user_id", "operation", "request_id");
CREATE INDEX "photo_study_coaching_images_session_id_idx" ON "public"."photo_study_coaching_images"("session_id");
ALTER TABLE "public"."photo_study_batches" ADD CONSTRAINT "photo_study_batches_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."photo_study_batches" ADD CONSTRAINT "photo_study_batches_user_id_target_notebook_id_fkey" FOREIGN KEY ("user_id", "target_notebook_id") REFERENCES "public"."student_wrong_question_notebooks"("user_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."photo_study_pages" ADD CONSTRAINT "photo_study_pages_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "public"."photo_study_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."photo_study_candidates" ADD CONSTRAINT "photo_study_candidates_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "public"."photo_study_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."photo_study_candidates" ADD CONSTRAINT "photo_study_candidates_wrong_question_id_fkey" FOREIGN KEY ("wrong_question_id") REFERENCES "public"."wrong_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."photo_study_sessions" ADD CONSTRAINT "photo_study_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."photo_study_sessions" ADD CONSTRAINT "photo_study_sessions_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "public"."photo_study_candidates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."photo_study_receipts" ADD CONSTRAINT "photo_study_receipts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."photo_study_coaching_images" ADD CONSTRAINT "photo_study_coaching_images_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."photo_study_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
