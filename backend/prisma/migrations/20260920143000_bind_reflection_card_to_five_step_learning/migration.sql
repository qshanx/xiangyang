ALTER TABLE "reflection_cards"
ADD COLUMN "lesson_five_step_learning_id" INTEGER;

CREATE UNIQUE INDEX "reflection_cards_five_step_learning_key"
ON "reflection_cards"("lesson_five_step_learning_id");

ALTER TABLE "reflection_cards"
ADD CONSTRAINT "reflection_cards_lesson_five_step_learning_id_fkey"
FOREIGN KEY ("lesson_five_step_learning_id")
REFERENCES "lesson_five_step_learnings"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;
