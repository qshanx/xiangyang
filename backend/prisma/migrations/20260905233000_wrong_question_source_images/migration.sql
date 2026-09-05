CREATE TABLE "student_wrong_question_source_images" (
  "id" SERIAL PRIMARY KEY,
  "draft_id" INTEGER UNIQUE REFERENCES "student_uploaded_wrong_question_drafts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "wrong_question_id" INTEGER UNIQUE REFERENCES "wrong_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "mime_type" VARCHAR(30) NOT NULL,
  "sha256" CHAR(64) NOT NULL,
  "data" BYTEA NOT NULL,
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "source_image_owner" CHECK (
    ("draft_id" IS NOT NULL AND "wrong_question_id" IS NULL AND "expires_at" IS NOT NULL) OR
    ("draft_id" IS NULL AND "wrong_question_id" IS NOT NULL AND "expires_at" IS NULL)
  ),
  CONSTRAINT "source_image_mime" CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp')),
  CONSTRAINT "source_image_size" CHECK (octet_length("data") BETWEEN 1 AND 10485760)
);
CREATE INDEX "student_wrong_question_source_images_expires_at_idx" ON "student_wrong_question_source_images"("expires_at");
