ALTER TABLE "question_banks" ADD COLUMN "course_id" INTEGER;
ALTER TABLE "question_banks" ADD CONSTRAINT "question_banks_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "question_banks_course_id_key" ON "question_banks"("course_id");
ALTER TABLE "questions" ADD COLUMN "authoring_state" VARCHAR(30);
ALTER TABLE "questions" ADD COLUMN "content_version" INTEGER;
ALTER TABLE "questions" ADD COLUMN "placement_version" INTEGER;
ALTER TABLE "questions" ADD CONSTRAINT "questions_authoring_state_check" CHECK ("authoring_state" IS NULL OR "authoring_state" IN ('draft', 'published_unbound', 'published_ready', 'retired'));
