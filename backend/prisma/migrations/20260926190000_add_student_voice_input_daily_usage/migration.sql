CREATE TABLE "student_voice_input_daily_usages" (
  "id" SERIAL NOT NULL,
  "user_id" INTEGER NOT NULL,
  "usage_date" DATE NOT NULL,
  "request_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "student_voice_input_daily_usages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "student_voice_input_daily_usages_user_id_usage_date_key"
  ON "student_voice_input_daily_usages"("user_id", "usage_date");

CREATE INDEX "student_voice_input_daily_usages_usage_date_idx"
  ON "student_voice_input_daily_usages"("usage_date");

CREATE TABLE "student_voice_input_active_tasks" (
  "user_id" INTEGER NOT NULL,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "student_voice_input_active_tasks_pkey" PRIMARY KEY ("user_id")
);
