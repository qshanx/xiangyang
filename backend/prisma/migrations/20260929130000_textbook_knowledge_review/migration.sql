CREATE TABLE "public"."knowledge_point_textbook_reviews" (
    "knowledge_point_id" INTEGER NOT NULL,
    "content_hash" CHAR(64) NOT NULL,
    "document_version_id" INTEGER,
    "section_version_id" INTEGER,
    "binding_id" INTEGER,
    "status" VARCHAR(20) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT NOT NULL,
    "reviewed_by_id" INTEGER NOT NULL,
    "reviewed_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "knowledge_point_textbook_reviews_pkey" PRIMARY KEY ("knowledge_point_id"),
    CONSTRAINT "knowledge_point_textbook_reviews_status_check" CHECK ("status" IN ('pass', 'problem', 'pending')),
    CONSTRAINT "knowledge_point_textbook_reviews_revision_check" CHECK ("revision" > 0),
    CONSTRAINT "knowledge_point_textbook_reviews_hash_check" CHECK ("content_hash" ~ '^[0-9a-f]{64}$')
);

CREATE INDEX "knowledge_point_textbook_reviews_status_idx" ON "public"."knowledge_point_textbook_reviews"("status");
ALTER TABLE "public"."knowledge_point_textbook_reviews" ADD CONSTRAINT "knowledge_point_textbook_reviews_knowledge_point_id_fkey" FOREIGN KEY ("knowledge_point_id") REFERENCES "public"."knowledge_points"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."knowledge_point_textbook_reviews" ADD CONSTRAINT "knowledge_point_textbook_reviews_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "public"."knowledge_point_textbook_review_events" (
    "id" BIGSERIAL NOT NULL,
    "knowledge_point_id" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL,
    "old_status" VARCHAR(20),
    "new_status" VARCHAR(20) NOT NULL,
    "old_binding_id" INTEGER,
    "new_binding_id" INTEGER,
    "old_document_version_id" INTEGER,
    "new_document_version_id" INTEGER,
    "old_section_version_id" INTEGER,
    "new_section_version_id" INTEGER,
    "content_hash" CHAR(64) NOT NULL,
    "note" TEXT NOT NULL,
    "reviewed_by_id" INTEGER NOT NULL,
    "reviewed_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "knowledge_point_textbook_review_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "knowledge_point_textbook_review_events_status_check" CHECK ("new_status" IN ('pass', 'problem', 'pending')),
    CONSTRAINT "knowledge_point_textbook_review_events_revision_check" CHECK ("revision" > 0)
);

CREATE UNIQUE INDEX "knowledge_point_textbook_review_events_point_revision_key" ON "public"."knowledge_point_textbook_review_events"("knowledge_point_id", "revision");
CREATE INDEX "knowledge_point_textbook_review_events_reviewer_time_idx" ON "public"."knowledge_point_textbook_review_events"("reviewed_by_id", "reviewed_at");

CREATE FUNCTION "public"."reject_textbook_review_event_mutation"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'textbook review events are append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "textbook_review_events_immutable"
BEFORE UPDATE OR DELETE ON "public"."knowledge_point_textbook_review_events"
FOR EACH ROW EXECUTE FUNCTION "public"."reject_textbook_review_event_mutation"();

CREATE TRIGGER "textbook_review_events_no_truncate"
BEFORE TRUNCATE ON "public"."knowledge_point_textbook_review_events"
FOR EACH STATEMENT EXECUTE FUNCTION "public"."reject_textbook_review_event_mutation"();
