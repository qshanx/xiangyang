ALTER TABLE "public"."classes" ADD COLUMN "teaching_owner_id" INTEGER;

CREATE UNIQUE INDEX "classes_teaching_owner_id_grade_id_name_key"
  ON "public"."classes"("teaching_owner_id", "grade_id", "name");

ALTER TABLE "public"."classes"
  ADD CONSTRAINT "classes_teaching_owner_id_fkey"
  FOREIGN KEY ("teaching_owner_id") REFERENCES "public"."users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
