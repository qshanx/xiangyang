-- CreateTable
CREATE TABLE "test_center_papers" (
    "id" UUID NOT NULL,
    "teacher_id" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "subject" VARCHAR(20) NOT NULL,
    "state" VARCHAR(20) NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "draft" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "test_center_papers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_center_versions" (
    "id" UUID NOT NULL,
    "paper_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_center_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_center_tasks" (
    "id" UUID NOT NULL,
    "teacher_id" INTEGER NOT NULL,
    "class_id" INTEGER NOT NULL,
    "version_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "deadline" TIMESTAMP(3),
    "withdrawn_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_center_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_center_attempts" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "student_id" INTEGER NOT NULL,
    "state" VARCHAR(20) NOT NULL DEFAULT 'assigned',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "answers" JSONB NOT NULL,
    "preliminary" JSONB,
    "grading_state" VARCHAR(20) NOT NULL DEFAULT 'waiting',
    "grading_started_at" TIMESTAMP(3),
    "final_grades" JSONB,
    "total_centi" INTEGER,
    "started_at" TIMESTAMP(3),
    "submitted_at" TIMESTAMP(3),
    "reviewed_at" TIMESTAMP(3),
    "reviewer_id" INTEGER,

    CONSTRAINT "test_center_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_center_assets" (
    "id" UUID NOT NULL,
    "paper_id" UUID,
    "attempt_id" UUID,
    "owner_id" INTEGER NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "mime" VARCHAR(80) NOT NULL,
    "bytes" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_center_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_center_audits" (
    "id" UUID NOT NULL,
    "actor_id" INTEGER NOT NULL,
    "entity_id" UUID NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "detail" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "test_center_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "test_center_papers_teacher_id_updated_at_idx" ON "test_center_papers"("teacher_id", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "test_center_versions_paper_id_revision_key" ON "test_center_versions"("paper_id", "revision");

-- CreateIndex
CREATE INDEX "test_center_tasks_teacher_id_created_at_idx" ON "test_center_tasks"("teacher_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "test_center_tasks_teacher_id_request_key_key" ON "test_center_tasks"("teacher_id", "request_key");

-- CreateIndex
CREATE INDEX "test_center_attempts_student_id_state_idx" ON "test_center_attempts"("student_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX "test_center_attempts_task_id_student_id_key" ON "test_center_attempts"("task_id", "student_id");

-- CreateIndex
CREATE INDEX "test_center_assets_paper_id_created_at_idx" ON "test_center_assets"("paper_id", "created_at");

-- CreateIndex
CREATE INDEX "test_center_assets_attempt_id_idx" ON "test_center_assets"("attempt_id");

-- CreateIndex
CREATE INDEX "test_center_audits_entity_id_created_at_idx" ON "test_center_audits"("entity_id", "created_at");

-- AddForeignKey
ALTER TABLE "test_center_papers" ADD CONSTRAINT "test_center_papers_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_versions" ADD CONSTRAINT "test_center_versions_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "test_center_papers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_tasks" ADD CONSTRAINT "test_center_tasks_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_tasks" ADD CONSTRAINT "test_center_tasks_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_tasks" ADD CONSTRAINT "test_center_tasks_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "test_center_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_attempts" ADD CONSTRAINT "test_center_attempts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_attempts" ADD CONSTRAINT "test_center_attempts_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_attempts" ADD CONSTRAINT "test_center_attempts_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "test_center_tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_assets" ADD CONSTRAINT "test_center_assets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_assets" ADD CONSTRAINT "test_center_assets_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "test_center_papers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_assets" ADD CONSTRAINT "test_center_assets_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "test_center_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_center_audits" ADD CONSTRAINT "test_center_audits_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

