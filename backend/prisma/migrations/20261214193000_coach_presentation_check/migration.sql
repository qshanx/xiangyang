-- Dedicated to bounded, synthetic checks. Retain the spent slots across application rollback.
CREATE TABLE "public"."coach_presentation_checks" (
    "campaign" VARCHAR(48) PRIMARY KEY,
    "user_id" INTEGER NOT NULL,
    "wrong_question_id" INTEGER NOT NULL,
    "model_id" INTEGER NOT NULL,
    "route_revision" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "learning_at" TIMESTAMP(3),
    "wrong_at" TIMESTAMP(3),
    "learning_answer" TEXT,
    "wrong_answer" TEXT
);
