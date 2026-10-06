-- Existing rounds keep their frozen versions and mixed learning behavior.
ALTER TABLE "public"."vocabulary_learning_rounds"
  ADD COLUMN "learning_mode" VARCHAR(20) NOT NULL DEFAULT 'mixed',
  ADD COLUMN "source_hash" CHAR(64);

ALTER TABLE "public"."vocabulary_learning_round_contents"
  ADD COLUMN "position" INTEGER,
  ADD COLUMN "source_entry_key" VARCHAR(150);

-- NULL positions identify historical maps; readers use the frozen entry order.
