ALTER TABLE "class_teachers"
  ADD COLUMN "subject_id" INTEGER;

ALTER TABLE "class_teachers"
  ADD CONSTRAINT "class_teachers_subject_id_fkey"
  FOREIGN KEY ("subject_id") REFERENCES "subjects"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "class_teachers_subject_id_idx" ON "class_teachers"("subject_id");

ALTER TABLE "class_teachers"
  ADD CONSTRAINT "class_teachers_subject_role_requires_subject"
  CHECK ("role" <> 'subject' OR "subject_id" IS NOT NULL) NOT VALID;
