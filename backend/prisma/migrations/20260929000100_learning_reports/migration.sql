-- CreateTable
CREATE TABLE "public"."learning_reports" (
    "id" UUID NOT NULL,
    "learner_id" INTEGER NOT NULL,
    "session_id" INTEGER NOT NULL,
    "published_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."learning_report_versions" (
    "report_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB,
    "scope" JSONB NOT NULL,
    "source_message_ids" INTEGER[],
    "content_hash" CHAR(64),
    "file_key" TEXT,
    "published_at" TIMESTAMP(3),

    CONSTRAINT "learning_report_versions_pkey" PRIMARY KEY ("report_id","version")
);

-- CreateTable
CREATE TABLE "public"."learning_report_jobs" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "learner_id" INTEGER NOT NULL,
    "request_key" VARCHAR(120) NOT NULL,
    "fingerprint" CHAR(64) NOT NULL,
    "request" JSONB NOT NULL,
    "retry_keys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "base_version" INTEGER NOT NULL,
    "requested_version" INTEGER NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'collecting',
    "lease_until" TIMESTAMP(3),
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "error_code" VARCHAR(80),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_report_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."learning_report_reads" (
    "parent_user_id" INTEGER NOT NULL,
    "report_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,

    CONSTRAINT "learning_report_reads_pkey" PRIMARY KEY ("parent_user_id","report_id")
);

-- CreateIndex
CREATE INDEX "learning_reports_learner_id_created_at_idx" ON "public"."learning_reports"("learner_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "learning_reports_id_learner_id_key" ON "public"."learning_reports"("id", "learner_id");

-- CreateIndex
CREATE INDEX "learning_report_jobs_status_lease_until_idx" ON "public"."learning_report_jobs"("status", "lease_until");

-- CreateIndex
CREATE UNIQUE INDEX "learning_report_jobs_learner_id_request_key_key" ON "public"."learning_report_jobs"("learner_id", "request_key");

-- CreateIndex
CREATE UNIQUE INDEX "learning_report_jobs_report_id_requested_version_key" ON "public"."learning_report_jobs"("report_id", "requested_version");

-- AddForeignKey
ALTER TABLE "public"."learning_reports" ADD CONSTRAINT "learning_reports_session_id_learner_id_fkey" FOREIGN KEY ("session_id", "learner_id") REFERENCES "public"."chat_sessions"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."learning_report_versions" ADD CONSTRAINT "learning_report_versions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."learning_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."learning_report_jobs" ADD CONSTRAINT "learning_report_jobs_report_id_learner_id_fkey" FOREIGN KEY ("report_id", "learner_id") REFERENCES "public"."learning_reports"("id", "learner_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."learning_report_jobs" ADD CONSTRAINT "learning_report_jobs_version_fkey" FOREIGN KEY ("report_id", "requested_version") REFERENCES "public"."learning_report_versions"("report_id", "version") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."learning_report_reads" ADD CONSTRAINT "learning_report_reads_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."learning_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."learning_report_reads" ADD CONSTRAINT "learning_report_reads_parent_fkey" FOREIGN KEY ("parent_user_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."learning_report_reads" ADD CONSTRAINT "learning_report_reads_version_fkey" FOREIGN KEY ("report_id", "version") REFERENCES "public"."learning_report_versions"("report_id", "version") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only one live update per report, including unclaimed and expired leases.
CREATE UNIQUE INDEX learning_report_jobs_one_active_report ON public.learning_report_jobs(report_id)
  WHERE status IN ('collecting', 'rendering');
ALTER TABLE public.learning_report_jobs ADD CONSTRAINT learning_report_jobs_status_check
  CHECK (status IN ('collecting', 'rendering', 'completed', 'failed'));
ALTER TABLE public.learning_reports ADD CONSTRAINT learning_reports_version_check CHECK (published_version >= 0);
ALTER TABLE public.learning_report_versions ADD CONSTRAINT learning_report_versions_complete_check
  CHECK (version > 0 AND (published_at IS NULL OR (content IS NOT NULL AND content_hash IS NOT NULL AND file_key IS NOT NULL)));
CREATE FUNCTION public.guard_published_learning_report_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'published report version is immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER learning_report_version_immutable BEFORE UPDATE OR DELETE ON public.learning_report_versions
  FOR EACH ROW EXECUTE FUNCTION public.guard_published_learning_report_version();
