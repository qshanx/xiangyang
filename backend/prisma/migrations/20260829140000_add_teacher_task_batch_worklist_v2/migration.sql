-- #43 keeps legacy publications readable.  The display name is a publication
-- snapshot, so later changes to the teacher account cannot rewrite history.
ALTER TABLE "teacher_task_publications"
  ADD COLUMN "publisher_display_name_snapshot" VARCHAR(200);

-- Keyset order for the bounded class batch worklist.  The existing two-column
-- index remains for its V1 callers.
CREATE INDEX "teacher_task_publications_class_scheduled_id_idx"
  ON "teacher_task_publications"("class_id", "scheduled_for" DESC, "id" DESC);
