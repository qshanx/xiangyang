-- CreateTable: study_tasks_daily
CREATE TABLE IF NOT EXISTS "study_tasks_daily" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "task_type" VARCHAR(20) NOT NULL,
    "source_type" VARCHAR(30),
    "source_id" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "completed_at" TIMESTAMP(3),
    "task_date" TIMESTAMP(3) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_tasks_daily_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "study_tasks_daily_user_id_task_date_source_type_source_id_key"
    ON "study_tasks_daily"("user_id", "task_date", "source_type", "source_id");

-- CreateIndex
CREATE INDEX "study_tasks_daily_user_id_task_date_status_idx"
    ON "study_tasks_daily"("user_id", "task_date", "status");

-- AddForeignKey
ALTER TABLE "study_tasks_daily"
    ADD CONSTRAINT "study_tasks_daily_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
