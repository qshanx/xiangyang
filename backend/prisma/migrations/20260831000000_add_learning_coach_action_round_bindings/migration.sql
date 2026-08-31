-- Learning coach reflection/action: additive bindings only.  Existing legacy cards
-- remain untouched; new coach cards are identifiable by source_round_id.

ALTER TABLE "action_cards"
  ADD COLUMN "source_round_id" INTEGER,
  ADD COLUMN "schedule_start_local_date" VARCHAR(10),
  ADD COLUMN "learning_timezone" VARCHAR(64);

ALTER TABLE "reflection_cards"
  ADD COLUMN "source_round_id" INTEGER;

CREATE UNIQUE INDEX "action_cards_source_round_id_key"
  ON "action_cards"("source_round_id");

CREATE UNIQUE INDEX "reflection_cards_source_round_id_key"
  ON "reflection_cards"("source_round_id");

ALTER TABLE "action_cards"
  ADD CONSTRAINT "action_cards_source_round_id_fkey"
  FOREIGN KEY ("source_round_id") REFERENCES "learning_rounds"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "reflection_cards"
  ADD CONSTRAINT "reflection_cards_source_round_id_fkey"
  FOREIGN KEY ("source_round_id") REFERENCES "learning_rounds"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
