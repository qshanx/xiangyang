ALTER TABLE "wrong_questions" ADD COLUMN "upload_coach_card" JSONB;
CREATE TABLE "student_uploaded_wrong_question_drafts" (
  "id" SERIAL NOT NULL,
  "user_id" INTEGER NOT NULL,
  "recognized" JSONB NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'recognized',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "student_uploaded_wrong_question_drafts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "student_uploaded_wrong_question_drafts_user_id_status_expires_at_idx" ON "student_uploaded_wrong_question_drafts"("user_id", "status", "expires_at");
ALTER TABLE "student_uploaded_wrong_question_drafts" ADD CONSTRAINT "student_uploaded_wrong_question_drafts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "student_uploaded_wrong_question_training_sets" (
  "id" SERIAL NOT NULL,
  "wrong_question_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "attempt" INTEGER NOT NULL,
  "question_ids" JSONB NOT NULL,
  "submitted_answers" JSONB,
  "status" VARCHAR(20) NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "student_uploaded_wrong_question_training_sets_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "student_uploaded_wrong_question_training_sets_wrong_question_id_attempt_key" ON "student_uploaded_wrong_question_training_sets"("wrong_question_id", "attempt");
CREATE INDEX "student_uploaded_wrong_question_training_sets_wrong_question_id_status_idx" ON "student_uploaded_wrong_question_training_sets"("wrong_question_id", "status");
ALTER TABLE "student_uploaded_wrong_question_training_sets" ADD CONSTRAINT "student_uploaded_wrong_question_training_sets_wrong_question_id_fkey" FOREIGN KEY ("wrong_question_id") REFERENCES "wrong_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_uploaded_wrong_question_training_sets" ADD CONSTRAINT "student_uploaded_wrong_question_training_sets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
