-- Additive: saved questions do not create wrong-question or correction facts.
CREATE TABLE "public"."photo_saved_questions" (
  "candidate_id" UUID NOT NULL,
  "user_id" INTEGER NOT NULL,
  "notebook_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "photo_saved_questions_pkey" PRIMARY KEY ("candidate_id"),
  CONSTRAINT "photo_saved_questions_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "public"."photo_study_candidates"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "photo_saved_questions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "photo_saved_questions_user_id_notebook_id_fkey" FOREIGN KEY ("user_id", "notebook_id") REFERENCES "public"."student_wrong_question_notebooks"("user_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "photo_saved_questions_user_id_notebook_id_idx" ON "public"."photo_saved_questions"("user_id", "notebook_id");
