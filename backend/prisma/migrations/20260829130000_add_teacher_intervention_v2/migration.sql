-- #23 V2 is additive.  Existing #11 publications and feedback remain readable:
-- every new field on an existing table is nullable and no legacy row is inferred.

ALTER TABLE "teacher_task_publications"
  ADD COLUMN "command_fingerprint_version" INTEGER,
  ADD COLUMN "publication_status" VARCHAR(20),
  ADD COLUMN "cancelled_at" TIMESTAMP(3),
  ADD COLUMN "cancelled_by_id" INTEGER,
  ADD COLUMN "cancellation_reason" VARCHAR(500),
  ADD COLUMN "resolution_ref" VARCHAR(160),
  ADD COLUMN "target_kind" VARCHAR(30),
  ADD COLUMN "content_snapshot" JSONB,
  ADD COLUMN "content_hash" VARCHAR(64),
  ADD COLUMN "authorization_audit_ref" VARCHAR(160),
  ADD COLUMN "authorized_learner_set_hash" VARCHAR(64),
  ADD COLUMN "authorization_state_version" INTEGER,
  ADD CONSTRAINT "teacher_task_publications_v2_status_ck" CHECK (
    "publication_status" IS NULL OR "publication_status" IN ('active', 'cancelled')
  ),
  ADD CONSTRAINT "teacher_task_publications_v2_cancel_shape_ck" CHECK (
    "publication_status" IS NULL
    OR ("publication_status" = 'active' AND "cancelled_at" IS NULL AND "cancelled_by_id" IS NULL AND "cancellation_reason" IS NULL)
    OR ("publication_status" = 'cancelled' AND "cancelled_at" IS NOT NULL AND "cancelled_by_id" IS NOT NULL AND "cancellation_reason" IS NOT NULL)
  ),
  ADD CONSTRAINT "teacher_task_publications_v2_version_ck" CHECK (
    "command_fingerprint_version" IS NULL OR "command_fingerprint_version" > 0
  ),
  ADD CONSTRAINT "teacher_task_publications_v2_authorization_version_ck" CHECK (
    "authorization_state_version" IS NULL OR "authorization_state_version" > 0
  ),
  ADD CONSTRAINT "teacher_task_publications_cancelled_by_fkey"
    FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "teacher_task_publications_resolution_ref_key"
  ON "teacher_task_publications"("resolution_ref");
CREATE INDEX "teacher_task_publications_class_status_scheduled_idx"
  ON "teacher_task_publications"("class_id", "publication_status", "scheduled_for");

ALTER TABLE "teacher_task_feedbacks"
  ADD COLUMN "feedback_ref" VARCHAR(160),
  ADD COLUMN "delivered_at" TIMESTAMP(3),
  ADD CONSTRAINT "teacher_task_feedbacks_v2_delivery_shape_ck" CHECK (
    ("feedback_ref" IS NULL AND "delivered_at" IS NULL)
    OR ("feedback_ref" IS NOT NULL AND "delivered_at" IS NOT NULL)
  );
CREATE UNIQUE INDEX "teacher_task_feedbacks_feedback_ref_key"
  ON "teacher_task_feedbacks"("feedback_ref");

CREATE TABLE "teacher_task_scope_resolutions" (
  "id" SERIAL NOT NULL,
  "resolution_ref" VARCHAR(160) NOT NULL,
  "teacher_id" INTEGER NOT NULL,
  "class_id" INTEGER NOT NULL,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "request_fingerprint_v2" VARCHAR(64) NOT NULL,
  "resolved_fingerprint" VARCHAR(64) NOT NULL,
  "resolved_content_hash" VARCHAR(64) NOT NULL,
  "resolved_scope" JSONB NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'issued',
  "resolved_at" TIMESTAMP(3) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "claimed_at" TIMESTAMP(3),
  "claim_fingerprint" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_scope_resolutions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_scope_resolutions_resolution_ref_key" UNIQUE ("resolution_ref"),
  CONSTRAINT "teacher_task_scope_resolutions_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "teacher_task_scope_resolutions_status_ck" CHECK ("status" IN ('issued', 'claimed')),
  CONSTRAINT "teacher_task_scope_resolutions_lifetime_ck" CHECK ("expires_at" > "resolved_at"),
  CONSTRAINT "teacher_task_scope_resolutions_claim_shape_ck" CHECK (
    ("status" = 'issued' AND "claimed_at" IS NULL AND "claim_fingerprint" IS NULL)
    OR ("status" = 'claimed' AND "claimed_at" IS NOT NULL AND "claim_fingerprint" IS NOT NULL)
  ),
  CONSTRAINT "teacher_task_scope_resolutions_teacher_fkey"
    FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_task_scope_resolutions_class_fkey"
    FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "teacher_task_scope_resolutions_teacher_class_status_expires_idx"
  ON "teacher_task_scope_resolutions"("teacher_id", "class_id", "status", "expires_at");

-- This candidate key lets a target prove that its learner and its daily task
-- belong to the same user, instead of merely pointing at two valid rows.
ALTER TABLE "study_tasks_daily"
  ADD CONSTRAINT "study_tasks_daily_id_user_id_key" UNIQUE ("id", "user_id");

CREATE TABLE "teacher_task_targets" (
  "id" SERIAL NOT NULL,
  "publication_id" INTEGER NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "daily_task_id" INTEGER NOT NULL,
  "target_ref" VARCHAR(160) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_targets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_targets_publication_learner_key" UNIQUE ("publication_id", "learner_id"),
  CONSTRAINT "teacher_task_targets_daily_task_id_key" UNIQUE ("daily_task_id"),
  CONSTRAINT "teacher_task_targets_target_ref_key" UNIQUE ("target_ref"),
  CONSTRAINT "teacher_task_targets_publication_fkey"
    FOREIGN KEY ("publication_id") REFERENCES "teacher_task_publications"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_task_targets_daily_task_learner_fkey"
    FOREIGN KEY ("daily_task_id", "learner_id") REFERENCES "study_tasks_daily"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
-- Cancellation acquires publication → targets → StudyTasksDaily.  These indexes
-- retain that order without a scan or a lock taken through an unrelated table.
CREATE INDEX "teacher_task_targets_learner_created_idx"
  ON "teacher_task_targets"("learner_id", "created_at");
CREATE INDEX "teacher_task_targets_publication_daily_task_idx"
  ON "teacher_task_targets"("publication_id", "daily_task_id");

CREATE TABLE "teacher_task_knowledge_targets" (
  "id" SERIAL NOT NULL,
  "target_id" INTEGER NOT NULL,
  "knowledge_point_ref" VARCHAR(160) NOT NULL,
  "knowledge_point_display_name_snapshot" VARCHAR(200) NOT NULL,
  "lesson_ref" VARCHAR(160) NOT NULL,
  "lesson_display_name_snapshot" VARCHAR(200) NOT NULL,
  "binding_ref" VARCHAR(160) NOT NULL,
  "binding_version" INTEGER NOT NULL,
  "document_version_ref" VARCHAR(160) NOT NULL,
  "resolution_ref" VARCHAR(160) NOT NULL,
  "content_hash" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_knowledge_targets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_knowledge_targets_target_point_key" UNIQUE ("target_id", "knowledge_point_ref"),
  CONSTRAINT "teacher_task_knowledge_targets_binding_version_ck" CHECK ("binding_version" > 0),
  CONSTRAINT "teacher_task_knowledge_targets_target_fkey"
    FOREIGN KEY ("target_id") REFERENCES "teacher_task_targets"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "teacher_task_knowledge_targets_lesson_binding_idx"
  ON "teacher_task_knowledge_targets"("lesson_ref", "binding_ref");

CREATE TABLE "teacher_task_private_notes" (
  "id" SERIAL NOT NULL,
  "note_ref" VARCHAR(160) NOT NULL,
  "publication_id" INTEGER NOT NULL,
  "learner_id" INTEGER,
  "author_teacher_id" INTEGER NOT NULL,
  "message" TEXT NOT NULL,
  "supersedes_note_id" INTEGER,
  "idempotency_key" VARCHAR(160) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "correlation_id" VARCHAR(100) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_private_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_private_notes_note_ref_key" UNIQUE ("note_ref"),
  CONSTRAINT "teacher_task_private_notes_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "teacher_task_private_notes_id_publication_key" UNIQUE ("id", "publication_id"),
  CONSTRAINT "teacher_task_private_notes_state_version_ck" CHECK ("state_version" > 0),
  CONSTRAINT "teacher_task_private_notes_no_self_supersede_ck" CHECK ("supersedes_note_id" IS NULL OR "supersedes_note_id" <> "id"),
  CONSTRAINT "teacher_task_private_notes_publication_fkey"
    FOREIGN KEY ("publication_id") REFERENCES "teacher_task_publications"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_task_private_notes_learner_fkey"
    FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_task_private_notes_author_fkey"
    FOREIGN KEY ("author_teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_task_private_notes_same_publication_supersede_fkey"
    FOREIGN KEY ("supersedes_note_id", "publication_id") REFERENCES "teacher_task_private_notes"("id", "publication_id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "teacher_task_private_notes_publication_learner_created_idx"
  ON "teacher_task_private_notes"("publication_id", "learner_id", "created_at");

CREATE TABLE "teacher_task_follow_up_projections" (
  "id" SERIAL NOT NULL,
  "target_id" INTEGER NOT NULL,
  "knowledge_point_ref" VARCHAR(160) NOT NULL,
  "source_cycle_ref" VARCHAR(160) NOT NULL,
  "source_attempt_ref" VARCHAR(160),
  "source_attempt_number" INTEGER NOT NULL,
  "source_state_version" INTEGER NOT NULL,
  "follow_up_step" VARCHAR(40) NOT NULL,
  "effect" VARCHAR(40) NOT NULL,
  "safe_error_code" VARCHAR(80),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_follow_up_projections_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_follow_up_projections_target_point_key" UNIQUE ("target_id", "knowledge_point_ref"),
  CONSTRAINT "teacher_task_follow_up_projections_source_cycle_ref_key" UNIQUE ("source_cycle_ref"),
  CONSTRAINT "teacher_task_follow_up_projections_version_ck" CHECK ("source_attempt_number" > 0 AND "source_state_version" > 0),
  CONSTRAINT "teacher_task_follow_up_projections_target_fkey"
    FOREIGN KEY ("target_id") REFERENCES "teacher_task_targets"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "teacher_task_follow_up_projections_effect_updated_idx"
  ON "teacher_task_follow_up_projections"("effect", "updated_at");

CREATE TABLE "teacher_task_follow_up_checkpoints" (
  "id" SERIAL NOT NULL,
  "cycle_ref" VARCHAR(160) NOT NULL,
  "projector_version" VARCHAR(40) NOT NULL,
  "last_source_state_version" INTEGER NOT NULL,
  "last_event_id" VARCHAR(200) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_follow_up_checkpoints_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_follow_up_checkpoints_cycle_projector_key" UNIQUE ("cycle_ref", "projector_version"),
  CONSTRAINT "teacher_task_follow_up_checkpoints_version_ck" CHECK ("last_source_state_version" >= 0)
);
CREATE INDEX "teacher_task_follow_up_checkpoints_last_event_idx"
  ON "teacher_task_follow_up_checkpoints"("last_event_id");

CREATE TABLE "teacher_task_follow_up_inbox" (
  "id" SERIAL NOT NULL,
  "event_id" VARCHAR(200) NOT NULL,
  "projector_version" VARCHAR(40) NOT NULL,
  "aggregate_ref" VARCHAR(160) NOT NULL,
  "source_state_version" INTEGER NOT NULL,
  "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_follow_up_inbox_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_follow_up_inbox_event_projector_key" UNIQUE ("event_id", "projector_version"),
  CONSTRAINT "teacher_task_follow_up_inbox_version_ck" CHECK ("source_state_version" > 0)
);
CREATE INDEX "teacher_task_follow_up_inbox_aggregate_version_idx"
  ON "teacher_task_follow_up_inbox"("aggregate_ref", "source_state_version");

CREATE TABLE "teacher_task_follow_up_reconcile_jobs" (
  "id" SERIAL NOT NULL,
  "job_ref" VARCHAR(160) NOT NULL,
  "cycle_ref" VARCHAR(160) NOT NULL,
  "projector_version" VARCHAR(40) NOT NULL,
  "expected_state_version" INTEGER NOT NULL,
  "observed_state_version" INTEGER NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lease_token_hash" VARCHAR(64),
  "lease_expires_at" TIMESTAMP(3),
  "last_error" VARCHAR(1000),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_follow_up_reconcile_jobs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_follow_up_reconcile_jobs_job_ref_key" UNIQUE ("job_ref"),
  CONSTRAINT "teacher_task_follow_up_reconcile_jobs_cycle_gap_key" UNIQUE ("cycle_ref", "projector_version", "expected_state_version", "observed_state_version"),
  CONSTRAINT "teacher_task_follow_up_reconcile_jobs_status_ck" CHECK ("status" IN ('pending', 'leased', 'completed', 'failed')),
  CONSTRAINT "teacher_task_follow_up_reconcile_jobs_shape_ck" CHECK (
    "attempts" >= 0 AND "expected_state_version" > 0 AND "observed_state_version" >= "expected_state_version"
    AND (("status" = 'leased' AND "lease_token_hash" IS NOT NULL AND "lease_expires_at" IS NOT NULL)
      OR ("status" <> 'leased' AND "lease_token_hash" IS NULL AND "lease_expires_at" IS NULL))
  )
);
CREATE INDEX "teacher_task_follow_up_reconcile_jobs_status_available_idx"
  ON "teacher_task_follow_up_reconcile_jobs"("status", "available_at", "id");

CREATE TABLE "teacher_task_follow_up_cycles" (
  "id" SERIAL NOT NULL,
  "cycle_ref" VARCHAR(160) NOT NULL,
  "teacher_task_target_ref" VARCHAR(160) NOT NULL,
  "knowledge_point_ref" VARCHAR(160) NOT NULL,
  "attempt_ref" VARCHAR(160) NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "lesson_ref" VARCHAR(160) NOT NULL,
  "binding_ref" VARCHAR(160) NOT NULL,
  "binding_version" INTEGER NOT NULL,
  "document_version_ref" VARCHAR(160) NOT NULL,
  "resolution_ref" VARCHAR(160) NOT NULL,
  "content_hash" VARCHAR(64) NOT NULL,
  "assessment_question_refs" VARCHAR(160)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(160)[],
  "assessment_question_hash" VARCHAR(64),
  "retest_question_refs" VARCHAR(160)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(160)[],
  "retest_question_hash" VARCHAR(64),
  "state" VARCHAR(40) NOT NULL,
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "retest_window_starts_at" TIMESTAMP(3),
  "retest_window_ends_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_follow_up_cycles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_follow_up_cycles_cycle_ref_key" UNIQUE ("cycle_ref"),
  CONSTRAINT "teacher_task_follow_up_cycles_attempt_ref_key" UNIQUE ("attempt_ref"),
  CONSTRAINT "teacher_task_follow_up_cycles_target_point_attempt_key" UNIQUE ("teacher_task_target_ref", "knowledge_point_ref", "attempt_number"),
  CONSTRAINT "teacher_task_follow_up_cycles_version_ck" CHECK ("attempt_number" > 0 AND "binding_version" > 0 AND "state_version" > 0),
  CONSTRAINT "teacher_task_follow_up_cycles_window_ck" CHECK (
    ("retest_window_starts_at" IS NULL AND "retest_window_ends_at" IS NULL)
    OR ("retest_window_starts_at" IS NOT NULL AND "retest_window_ends_at" IS NOT NULL AND "retest_window_ends_at" >= "retest_window_starts_at")
  )
);
CREATE INDEX "teacher_task_follow_up_cycles_target_state_idx"
  ON "teacher_task_follow_up_cycles"("teacher_task_target_ref", "state");

CREATE TABLE "teacher_task_follow_up_command_receipts" (
  "id" SERIAL NOT NULL,
  "cycle_id" INTEGER NOT NULL,
  "command_key" VARCHAR(160) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "expected_state_version" INTEGER NOT NULL,
  "result_snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_follow_up_command_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_follow_up_command_receipts_cycle_key" UNIQUE ("cycle_id", "command_key"),
  CONSTRAINT "teacher_task_follow_up_command_receipts_version_ck" CHECK ("expected_state_version" > 0),
  CONSTRAINT "teacher_task_follow_up_command_receipts_cycle_fkey"
    FOREIGN KEY ("cycle_id") REFERENCES "teacher_task_follow_up_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "teacher_task_follow_up_jobs" (
  "id" SERIAL NOT NULL,
  "job_ref" VARCHAR(160) NOT NULL,
  "cycle_ref" VARCHAR(160) NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "step" VARCHAR(40) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lease_token_hash" VARCHAR(64),
  "lease_expires_at" TIMESTAMP(3),
  "last_error" VARCHAR(1000),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teacher_task_follow_up_jobs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_task_follow_up_jobs_job_ref_key" UNIQUE ("job_ref"),
  CONSTRAINT "teacher_task_follow_up_jobs_cycle_step_key" UNIQUE ("cycle_ref", "attempt_number", "step"),
  CONSTRAINT "teacher_task_follow_up_jobs_status_ck" CHECK ("status" IN ('pending', 'leased', 'completed', 'failed')),
  CONSTRAINT "teacher_task_follow_up_jobs_shape_ck" CHECK (
    "attempts" >= 0 AND "attempt_number" > 0
    AND (("status" = 'leased' AND "lease_token_hash" IS NOT NULL AND "lease_expires_at" IS NOT NULL)
      OR ("status" <> 'leased' AND "lease_token_hash" IS NULL AND "lease_expires_at" IS NULL))
  )
);
CREATE INDEX "teacher_task_follow_up_jobs_status_available_idx"
  ON "teacher_task_follow_up_jobs"("status", "available_at", "id");

ALTER TABLE "learning_event_outbox"
  ADD COLUMN "parked_at" TIMESTAMP(3),
  ADD COLUMN "park_reason" VARCHAR(200),
  ADD CONSTRAINT "learning_event_outbox_park_shape_ck" CHECK (
    "status" <> 'parked' OR ("parked_at" IS NOT NULL AND "park_reason" IS NOT NULL)
  );
CREATE INDEX "learning_event_outbox_replay_idx"
  ON "learning_event_outbox"("event_type", "aggregate_ref", "state_version", "event_id");
CREATE INDEX "learning_event_outbox_status_parked_idx"
  ON "learning_event_outbox"("status", "parked_at", "id");
