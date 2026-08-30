CREATE TABLE "class_teaching_review_refresh_event_inbox" (
  "id" SERIAL NOT NULL,
  "event_id" VARCHAR(200) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "class_teaching_review_refresh_event_inbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_teaching_review_refresh_event_inbox_event_id_key"
  ON "class_teaching_review_refresh_event_inbox"("event_id");
