CREATE TABLE "student_wrong_question_notebooks" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "name" VARCHAR(24) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "student_wrong_question_notebooks_user_id_name_key" ON "student_wrong_question_notebooks"("user_id", "name");
CREATE UNIQUE INDEX "student_wrong_question_notebooks_user_id_id_key" ON "student_wrong_question_notebooks"("user_id", "id");

CREATE TABLE "student_wrong_question_notebook_bootstraps" (
  "user_id" INTEGER PRIMARY KEY REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "initialized_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "wrong_questions" ADD COLUMN "notebook_id" INTEGER;
CREATE INDEX "wrong_questions_user_id_notebook_id_idx" ON "wrong_questions"("user_id", "notebook_id");
ALTER TABLE "wrong_questions" ADD CONSTRAINT "wrong_questions_user_id_notebook_id_fkey"
  FOREIGN KEY ("user_id", "notebook_id") REFERENCES "student_wrong_question_notebooks"("user_id", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
