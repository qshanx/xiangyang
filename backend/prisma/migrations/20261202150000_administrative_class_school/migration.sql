ALTER TABLE "public"."classes"
  ADD COLUMN "school_id" INTEGER,
  ADD CONSTRAINT "classes_school_id_fkey" FOREIGN KEY ("school_id")
    REFERENCES "public"."schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "classes_administrative_school_check"
    CHECK ("school_id" IS NULL OR "teaching_owner_id" IS NULL);

CREATE INDEX "classes_school_id_idx" ON "public"."classes"("school_id");
