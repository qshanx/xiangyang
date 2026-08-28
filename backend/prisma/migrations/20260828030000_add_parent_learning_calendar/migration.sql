BEGIN;

-- #57: additive calendar facts.  The owner keeps old task_date for compatibility,
-- but calendar reads use only the persisted Shanghai local date/timezone below.
ALTER TABLE "study_tasks_daily" ADD COLUMN "learning_local_date" VARCHAR(10);
ALTER TABLE "study_tasks_daily" ADD COLUMN "learning_timezone" VARCHAR(64);

CREATE TABLE "learning_calendar_revisions" (
  "learner_id" INTEGER NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learning_calendar_revisions_pkey" PRIMARY KEY ("learner_id"),
  CONSTRAINT "learning_calendar_revisions_learner_id_fkey" FOREIGN KEY ("learner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "learning_calendar_backfill_audits" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "policy_version" INTEGER NOT NULL,
  "timezone" VARCHAR(64) NOT NULL,
  "task_count" INTEGER NOT NULL,
  "verified_task_count" INTEGER NOT NULL,
  "completed_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "learning_calendar_backfill_audits_pkey" PRIMARY KEY ("id")
);

-- Every account can become the learner side of a shared-self session. Keep the
-- initial revision persistent instead of synthesizing it at read time.
CREATE OR REPLACE FUNCTION learning_calendar_initialize_learner_revision() RETURNS trigger AS $$
BEGIN
  INSERT INTO "learning_calendar_revisions" ("learner_id", "revision", "updated_at")
  VALUES (NEW."id", 1, CURRENT_TIMESTAMP)
  ON CONFLICT ("learner_id") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER users_learning_calendar_revision_init
AFTER INSERT ON "users"
FOR EACH ROW EXECUTE FUNCTION learning_calendar_initialize_learner_revision();

-- Install compatibility before the historical write/audit phase so an old
-- binary cannot write an unversioned or UTC-misaligned fact in between.
CREATE OR REPLACE FUNCTION learning_calendar_sync_legacy_task() RETURNS trigger AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND (NEW."learning_local_date" IS NULL OR NEW."learning_timezone" IS NULL))
    OR (TG_OP = 'UPDATE' AND NEW."task_date" IS DISTINCT FROM OLD."task_date"
      AND NEW."learning_local_date" IS NOT DISTINCT FROM OLD."learning_local_date"
      AND NEW."learning_timezone" IS NOT DISTINCT FROM OLD."learning_timezone") THEN
    NEW."learning_timezone" := 'Asia/Shanghai';
    NEW."learning_local_date" := to_char((NEW."task_date" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER study_tasks_daily_learning_calendar_legacy_sync
BEFORE INSERT OR UPDATE OF "task_date" ON "study_tasks_daily"
FOR EACH ROW EXECUTE FUNCTION learning_calendar_sync_legacy_task();

-- Revision always advances after the task row/unique key, so old and new
-- binaries share one lock order during a rolling deployment.
CREATE OR REPLACE FUNCTION learning_calendar_bump_task_revision() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT'
    OR NEW."task_date" IS DISTINCT FROM OLD."task_date"
    OR NEW."status" IS DISTINCT FROM OLD."status" THEN
    INSERT INTO "learning_calendar_revisions" ("learner_id", "revision", "updated_at")
    VALUES (NEW."user_id", 2, CURRENT_TIMESTAMP)
    ON CONFLICT ("learner_id") DO UPDATE
      SET "revision" = "learning_calendar_revisions"."revision" + 1,
          "updated_at" = CURRENT_TIMESTAMP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER study_tasks_daily_learning_calendar_revision_bump
AFTER INSERT OR UPDATE OF "task_date", "status" ON "study_tasks_daily"
FOR EACH ROW EXECUTE FUNCTION learning_calendar_bump_task_revision();

-- #19 first-release policy is fixed Asia/Shanghai.  This statement is the only
-- historical conversion and audit records exact before/after counts.
UPDATE "study_tasks_daily"
SET "learning_timezone" = 'Asia/Shanghai',
    "learning_local_date" = to_char(("task_date" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD');

DO $$
DECLARE total_count INTEGER; verified_count INTEGER;
BEGIN
  SELECT count(*) INTO total_count FROM "study_tasks_daily";
  SELECT count(*) INTO verified_count FROM "study_tasks_daily"
    WHERE "learning_timezone" = 'Asia/Shanghai'
      AND "learning_local_date" = to_char(("task_date" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD');
  IF total_count <> verified_count THEN RAISE EXCEPTION 'learning calendar backfill incomplete'; END IF;
  INSERT INTO "learning_calendar_backfill_audits" ("id", "policy_version", "timezone", "task_count", "verified_task_count", "completed_at")
  VALUES (1, 1, 'Asia/Shanghai', total_count, verified_count, CURRENT_TIMESTAMP);
END $$;

INSERT INTO "learning_calendar_revisions" ("learner_id", "revision")
SELECT "id", 1 FROM "users"
ON CONFLICT ("learner_id") DO NOTHING;

-- A validated CHECK lets PostgreSQL establish the invariant before SET NOT NULL,
-- avoiding a second full-table validation scan during rolling deployment.
ALTER TABLE "study_tasks_daily" ADD CONSTRAINT "study_tasks_daily_learning_local_date_present" CHECK ("learning_local_date" IS NOT NULL) NOT VALID;
ALTER TABLE "study_tasks_daily" ADD CONSTRAINT "study_tasks_daily_learning_timezone_present" CHECK ("learning_timezone" IS NOT NULL) NOT VALID;
ALTER TABLE "study_tasks_daily" VALIDATE CONSTRAINT "study_tasks_daily_learning_local_date_present";
ALTER TABLE "study_tasks_daily" VALIDATE CONSTRAINT "study_tasks_daily_learning_timezone_present";
ALTER TABLE "study_tasks_daily" ALTER COLUMN "learning_local_date" SET NOT NULL;
ALTER TABLE "study_tasks_daily" ALTER COLUMN "learning_timezone" SET NOT NULL;
ALTER TABLE "study_tasks_daily" DROP CONSTRAINT "study_tasks_daily_learning_local_date_present";
ALTER TABLE "study_tasks_daily" DROP CONSTRAINT "study_tasks_daily_learning_timezone_present";
CREATE INDEX "study_tasks_daily_calendar_status_idx"
  ON "study_tasks_daily"("user_id", "learning_local_date", "learning_timezone", "status");

COMMIT;
