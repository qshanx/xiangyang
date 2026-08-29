-- Expand-only #28: old binaries retain their student_request jobs and all new
-- state is additive. Rollback disables claimers; these durable rows remain.
ALTER TABLE "periodic_learning_summary_jobs"
  ADD COLUMN "trigger" VARCHAR(30) NOT NULL DEFAULT 'student_request',
  ADD COLUMN "business_key" VARCHAR(500);
CREATE UNIQUE INDEX "periodic_learning_summary_jobs_trigger_business_key_key"
  ON "periodic_learning_summary_jobs"("trigger", "business_key");

CREATE TABLE "periodic_summary_automation_state" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "automation_activated_at" TIMESTAMP(3) NOT NULL,
  "policy_version" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "periodic_summary_automation_state_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "periodic_summary_automation_cursors" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "period_type" VARCHAR(10) NOT NULL,
  "timezone" VARCHAR(100) NOT NULL,
  "status" VARCHAR(20) NOT NULL,
  "first_observed_eligible_at" TIMESTAMP(3) NOT NULL,
  "cursor_after" TIMESTAMP(3) NOT NULL,
  "next_local_start" VARCHAR(10),
  "next_local_end" VARCHAR(10),
  "lease_until" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" VARCHAR(200),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "periodic_summary_automation_cursors_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "periodic_summary_automation_cursors_learner_id_period_type_timezone_key"
  ON "periodic_summary_automation_cursors"("learner_id", "period_type", "timezone");
CREATE INDEX "periodic_summary_automation_cursors_status_lease_until_id_idx"
  ON "periodic_summary_automation_cursors"("status", "lease_until", "id");
ALTER TABLE "periodic_summary_automation_cursors" ADD CONSTRAINT "periodic_summary_automation_cursors_learner_id_fkey"
  FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "periodic_summary_refresh_intents" (
  "id" SERIAL NOT NULL,
  "range_id" INTEGER NOT NULL,
  "requested_generation" INTEGER NOT NULL DEFAULT 0,
  "applied_generation" INTEGER NOT NULL DEFAULT 0,
  "claimed_generation" INTEGER,
  "lease_until" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" VARCHAR(200),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "periodic_summary_refresh_intents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "periodic_summary_refresh_intents_range_id_key" ON "periodic_summary_refresh_intents"("range_id");
CREATE INDEX "periodic_summary_refresh_intents_applied_generation_requested_generation_lease_until_id_idx"
  ON "periodic_summary_refresh_intents"("applied_generation", "requested_generation", "lease_until", "id");
ALTER TABLE "periodic_summary_refresh_intents" ADD CONSTRAINT "periodic_summary_refresh_intents_range_id_fkey"
  FOREIGN KEY ("range_id") REFERENCES "periodic_learning_summary_ranges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "periodic_summary_refresh_event_inbox" (
  "event_id" VARCHAR(200) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "periodic_summary_refresh_event_inbox_pkey" PRIMARY KEY ("event_id")
);
