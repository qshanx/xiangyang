CREATE TABLE "chat_message_feedback_v2" (
    "id" SERIAL NOT NULL,
    "message_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "session_id" INTEGER NOT NULL,
    "question_message_id" INTEGER,
    "rating" VARCHAR(20) NOT NULL,
    "category" VARCHAR(40),
    "detail" VARCHAR(1000),
    "question_snapshot" TEXT NOT NULL,
    "answer_snapshot" TEXT NOT NULL,
    "sources_snapshot" JSONB,
    "subject" VARCHAR(50) NOT NULL,
    "knowledge_base_id" INTEGER,
    "review_status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_message_feedback_v2_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "chat_message_feedback_v2_message_id_user_id_key"
ON "chat_message_feedback_v2"("message_id", "user_id");

CREATE INDEX "chat_message_feedback_v2_review_status_created_at_idx"
ON "chat_message_feedback_v2"("review_status", "created_at");

CREATE INDEX "chat_message_feedback_v2_user_id_created_at_idx"
ON "chat_message_feedback_v2"("user_id", "created_at");

ALTER TABLE "chat_message_feedback_v2"
ADD CONSTRAINT "chat_message_feedback_v2_message_id_fkey"
FOREIGN KEY ("message_id") REFERENCES "chat_messages_v2"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "chat_message_feedback_v2"
ADD CONSTRAINT "chat_message_feedback_v2_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
