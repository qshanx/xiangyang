-- #56 foundation only: no backfill, cutover, HTTP, or legacy V2 mutation.
-- Canonical rows are created by later private owners after identity provenance
-- and deletion coordination have landed.

CREATE TABLE "tutor_answer_identities" (
  "id" SERIAL NOT NULL,
  "public_id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "learner_id" INTEGER NOT NULL,
  "v1_session_id" INTEGER,
  "v1_message_id" INTEGER,
  "v2_session_id" INTEGER,
  "v2_message_id" INTEGER,
  "availability" VARCHAR(20) NOT NULL DEFAULT 'active',
  "identity_version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "tutor_answer_identities_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tutor_answer_identities_origin_check"
    CHECK (
      ("v1_session_id" IS NOT NULL AND "v1_message_id" IS NOT NULL
        AND "v2_session_id" IS NULL AND "v2_message_id" IS NULL)
      OR
      ("v2_session_id" IS NOT NULL AND "v2_message_id" IS NOT NULL
        AND "v1_session_id" IS NULL AND "v1_message_id" IS NULL)
    ),
  CONSTRAINT "tutor_answer_identities_availability_check"
    CHECK ("availability" IN ('active', 'soft_deleted', 'unavailable')),
  CONSTRAINT "tutor_answer_identities_identity_version_check"
    CHECK ("identity_version" >= 1)
);

CREATE UNIQUE INDEX "tutor_answer_identities_public_id_key"
  ON "tutor_answer_identities"("public_id");
CREATE UNIQUE INDEX "tutor_answer_identities_v1_message_id_key"
  ON "tutor_answer_identities"("v1_message_id");
CREATE UNIQUE INDEX "tutor_answer_identities_v2_message_id_key"
  ON "tutor_answer_identities"("v2_message_id");
CREATE UNIQUE INDEX "tutor_answer_identities_id_learner_id_key"
  ON "tutor_answer_identities"("id", "learner_id");
CREATE UNIQUE INDEX "tutor_answer_identities_v1_message_id_v1_session_id_key"
  ON "tutor_answer_identities"("v1_message_id", "v1_session_id");
CREATE UNIQUE INDEX "tutor_answer_identities_v2_message_id_v2_session_id_key"
  ON "tutor_answer_identities"("v2_message_id", "v2_session_id");

CREATE UNIQUE INDEX "chat_sessions_id_user_id_key"
  ON "chat_sessions"("id", "user_id");
CREATE UNIQUE INDEX "chat_messages_id_session_id_key"
  ON "chat_messages"("id", "session_id");
CREATE UNIQUE INDEX "chat_sessions_v2_id_user_id_key"
  ON "chat_sessions_v2"("id", "user_id");
CREATE UNIQUE INDEX "chat_messages_v2_id_session_id_key"
  ON "chat_messages_v2"("id", "session_id");

ALTER TABLE "tutor_answer_identities"
  ADD CONSTRAINT "tutor_answer_identities_learner_id_fkey"
  FOREIGN KEY ("learner_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tutor_answer_identities"
  ADD CONSTRAINT "tutor_answer_identities_v1_session_id_learner_id_fkey"
  FOREIGN KEY ("v1_session_id", "learner_id") REFERENCES "chat_sessions"("id", "user_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tutor_answer_identities"
  ADD CONSTRAINT "tutor_answer_identities_v1_message_id_session_id_fkey"
  FOREIGN KEY ("v1_message_id", "v1_session_id") REFERENCES "chat_messages"("id", "session_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tutor_answer_identities"
  ADD CONSTRAINT "tutor_answer_identities_v2_session_id_learner_id_fkey"
  FOREIGN KEY ("v2_session_id", "learner_id") REFERENCES "chat_sessions_v2"("id", "user_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tutor_answer_identities"
  ADD CONSTRAINT "tutor_answer_identities_v2_message_id_session_id_fkey"
  FOREIGN KEY ("v2_message_id", "v2_session_id") REFERENCES "chat_messages_v2"("id", "session_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tutor_response_feedbacks" (
  "id" SERIAL NOT NULL,
  "public_id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "answer_identity_id" INTEGER NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "rating" VARCHAR(20) NOT NULL,
  "category" VARCHAR(40),
  "review_status" VARCHAR(20) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "current_revision_version" INTEGER NOT NULL DEFAULT 1,
  "v2_compatibility_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "tutor_response_feedbacks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tutor_response_feedbacks_rating_check"
    CHECK ("rating" IN ('helpful', 'not_helpful')),
  CONSTRAINT "tutor_response_feedbacks_review_status_check"
    CHECK ("review_status" IN ('pending', 'accepted', 'dismissed', 'not_required')),
  CONSTRAINT "tutor_response_feedbacks_category_check"
    CHECK ("category" IS NULL OR "category" IN (
      'ANSWER_INCORRECT', 'CHAPTER_PAGE_WRONG', 'SOURCE_WRONG', 'INCOMPLETE', 'IRRELEVANT', 'OTHER'
    )),
  CONSTRAINT "tutor_response_feedbacks_state_version_check"
    CHECK ("state_version" >= 1),
  CONSTRAINT "tutor_response_feedbacks_current_revision_version_check"
    CHECK ("current_revision_version" >= 1),
  CONSTRAINT "tutor_response_feedbacks_current_state_check"
    CHECK (
      ("rating" = 'helpful' AND "category" IS NULL AND "review_status" = 'not_required')
      OR
      ("rating" = 'not_helpful' AND "category" IS NOT NULL AND "review_status" IN ('pending', 'accepted', 'dismissed'))
    )
);

CREATE UNIQUE INDEX "tutor_response_feedbacks_public_id_key"
  ON "tutor_response_feedbacks"("public_id");
CREATE UNIQUE INDEX "tutor_response_feedbacks_answer_identity_id_key"
  ON "tutor_response_feedbacks"("answer_identity_id");
CREATE UNIQUE INDEX "tutor_response_feedbacks_v2_compatibility_id_key"
  ON "tutor_response_feedbacks"("v2_compatibility_id");
CREATE UNIQUE INDEX "tutor_response_feedbacks_id_current_revision_version_key"
  ON "tutor_response_feedbacks"("id", "current_revision_version");
CREATE UNIQUE INDEX "tutor_response_feedbacks_answer_identity_id_learner_id_key"
  ON "tutor_response_feedbacks"("answer_identity_id", "learner_id");

ALTER TABLE "tutor_response_feedbacks"
  ADD CONSTRAINT "tutor_response_feedbacks_answer_identity_id_learner_id_fkey"
  FOREIGN KEY ("answer_identity_id", "learner_id")
  REFERENCES "tutor_answer_identities"("id", "learner_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tutor_response_feedbacks"
  ADD CONSTRAINT "tutor_response_feedbacks_learner_id_fkey"
  FOREIGN KEY ("learner_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "tutor_response_feedback_revisions" (
  "id" SERIAL NOT NULL,
  "public_id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "feedback_id" INTEGER NOT NULL,
  "version" INTEGER NOT NULL,
  "rating" VARCHAR(20) NOT NULL,
  "category" VARCHAR(40),
  "detail" VARCHAR(1000),
  "correction" VARCHAR(2000),
  "snapshot_schema_version" INTEGER NOT NULL,
  "sanitizer_version" VARCHAR(80) NOT NULL,
  "question_snapshot" TEXT,
  "answer_snapshot" TEXT,
  "sources_snapshot" JSONB,
  "has_attachment" BOOLEAN NOT NULL,
  "question_truncated" BOOLEAN NOT NULL,
  "answer_truncated" BOOLEAN NOT NULL,
  "sources_truncated" BOOLEAN NOT NULL,
  "payload_hash" CHAR(64) NOT NULL,
  "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "tutor_response_feedback_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tutor_response_feedback_revisions_version_check"
    CHECK ("version" >= 1),
  CONSTRAINT "tutor_response_feedback_revisions_rating_check"
    CHECK ("rating" IN ('helpful', 'not_helpful')),
  CONSTRAINT "tutor_response_feedback_revisions_category_check"
    CHECK ("category" IS NULL OR "category" IN (
      'ANSWER_INCORRECT', 'CHAPTER_PAGE_WRONG', 'SOURCE_WRONG', 'INCOMPLETE', 'IRRELEVANT', 'OTHER'
    )),
  CONSTRAINT "tutor_response_feedback_revisions_snapshot_schema_version_check"
    CHECK ("snapshot_schema_version" >= 1),
  CONSTRAINT "tutor_response_feedback_revisions_payload_hash_check"
    CHECK ("payload_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "tutor_response_feedback_revisions_snapshot_check"
    CHECK (
      (
        "rating" = 'helpful'
        AND "category" IS NULL
        AND "detail" IS NULL
        AND "correction" IS NULL
        AND "question_snapshot" IS NULL
        AND "answer_snapshot" IS NULL
        AND "sources_snapshot" IS NULL
        AND "has_attachment" = FALSE
        AND "question_truncated" = FALSE
        AND "answer_truncated" = FALSE
        AND "sources_truncated" = FALSE
      )
      OR
      (
        "rating" = 'not_helpful'
        AND "category" IS NOT NULL
        AND "question_snapshot" IS NOT NULL
        AND "answer_snapshot" IS NOT NULL
        AND "sources_snapshot" IS NOT NULL
      )
    )
);

CREATE UNIQUE INDEX "tutor_response_feedback_revisions_public_id_key"
  ON "tutor_response_feedback_revisions"("public_id");
CREATE UNIQUE INDEX "tutor_response_feedback_revisions_feedback_id_version_key"
  ON "tutor_response_feedback_revisions"("feedback_id", "version");

ALTER TABLE "tutor_response_feedback_revisions"
  ADD CONSTRAINT "tutor_response_feedback_revisions_feedback_id_fkey"
  FOREIGN KEY ("feedback_id") REFERENCES "tutor_response_feedbacks"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma cannot express this deferred self-owned current-revision fence.
ALTER TABLE "tutor_response_feedbacks"
  ADD CONSTRAINT "tutor_response_feedbacks_current_revision_fkey"
  FOREIGN KEY ("id", "current_revision_version")
  REFERENCES "tutor_response_feedback_revisions"("feedback_id", "version")
  ON DELETE NO ACTION ON UPDATE CASCADE
  DEFERRABLE INITIALLY DEFERRED;
