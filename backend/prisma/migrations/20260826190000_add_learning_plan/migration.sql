-- LearningPlan 每日决策链：纯新增三张表，发布顺序为先 migrate 后代码；旧版本应用忽略新表即可回滚。

CREATE TABLE "learning_plan_versions" (
  "id" SERIAL NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "local_date" VARCHAR(10) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL,
  "version" INTEGER NOT NULL,
  "change_reason" VARCHAR(60) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "learning_plan_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_plan_versions_learner_id_local_date_version_key"
    UNIQUE ("learner_id", "local_date", "version")
);

CREATE INDEX "learning_plan_versions_learner_id_local_date_idx"
  ON "learning_plan_versions"("learner_id", "local_date");

CREATE TABLE "learning_plan_items" (
  "id" SERIAL NOT NULL,
  "plan_version_id" INTEGER NOT NULL,
  "candidate_key" VARCHAR(160) NOT NULL,
  "source_type" VARCHAR(40) NOT NULL,
  "source_snapshot" JSONB,
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "action" JSONB NOT NULL,
  "priority_tier" INTEGER NOT NULL,
  "rank" INTEGER NOT NULL,
  "role" VARCHAR(10) NOT NULL,
  "priority_reason" VARCHAR(200) NOT NULL,
  "existing_task_id" INTEGER,
  "materialized_task_id" INTEGER,
  "scheduled_for" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "learning_plan_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_plan_items_plan_version_id_candidate_key_key"
    UNIQUE ("plan_version_id", "candidate_key"),
  CONSTRAINT "learning_plan_items_plan_version_id_fkey"
    FOREIGN KEY ("plan_version_id") REFERENCES "learning_plan_versions"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "family_agreements" (
  "id" SERIAL NOT NULL,
  "parent_id" INTEGER NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "candidate_key" VARCHAR(160) NOT NULL,
  "candidate_snapshot" JSONB NOT NULL,
  "proposed_for" TIMESTAMP(3) NOT NULL,
  "confirmed_for" TIMESTAMP(3),
  "status" VARCHAR(20) NOT NULL DEFAULT 'proposed',
  "state_version" INTEGER NOT NULL DEFAULT 1,
  "idempotency_key" VARCHAR(100) NOT NULL,
  "command_fingerprint" VARCHAR(64) NOT NULL,
  "materialized_task_id" INTEGER,
  "proposed_at" TIMESTAMP(3) NOT NULL,
  "status_changed_at" TIMESTAMP(3),
  "confirmed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "family_agreements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "family_agreements_learner_id_idempotency_key_key"
    UNIQUE ("learner_id", "idempotency_key")
);

CREATE INDEX "family_agreements_learner_id_status_idx"
  ON "family_agreements"("learner_id", "status");
