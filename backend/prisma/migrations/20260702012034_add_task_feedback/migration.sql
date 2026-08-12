-- CreateTable: task_feedback
CREATE TABLE IF NOT EXISTS "task_feedback" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "task_id" INTEGER,
    "task_type" VARCHAR(20) NOT NULL,
    "source_id" INTEGER,
    "subject" VARCHAR(100),
    "task_title" VARCHAR(200),
    "correct_count" INTEGER,
    "total_count" INTEGER,
    "accuracy" INTEGER,
    "mastered" INTEGER,
    "estimated_growth" INTEGER,
    "estimated_ability_gain" INTEGER,
    "estimated_risk_change" INTEGER,
    "extra" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "task_feedback_user_id_created_at_idx" ON "task_feedback"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "task_feedback"
    ADD CONSTRAINT "task_feedback_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
