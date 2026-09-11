CREATE TABLE "wrong_question_coaching_images" (
  "id" SERIAL NOT NULL,
  "wrong_question_id" INTEGER NOT NULL,
  "mime_type" VARCHAR(30) NOT NULL,
  "data" BYTEA NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wrong_question_coaching_images_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "wrong_question_coaching_images_wrong_question_id_fkey"
    FOREIGN KEY ("wrong_question_id") REFERENCES "wrong_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "wrong_question_coaching_images_wrong_question_id_idx" ON "wrong_question_coaching_images"("wrong_question_id");
