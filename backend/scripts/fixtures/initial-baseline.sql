-- Reconstructed pre-incremental baseline. See docs/audits/2026-09-21-rag-baseline/README.md.

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "username" VARCHAR(50) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "phone" VARCHAR(20),
    "email" VARCHAR(100),
    "avatar" VARCHAR(500),
    "status" INTEGER NOT NULL DEFAULT 1,
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "grade_id" INTEGER,
    "school_name" VARCHAR(200),
    "enrollment_date" TIMESTAMP(3),
    "learning_goal" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "relation" VARCHAR(20),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parent_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_children" (
    "id" SERIAL NOT NULL,
    "parent_id" INTEGER NOT NULL,
    "child_id" INTEGER NOT NULL,
    "relation" VARCHAR(20),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "parent_children_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "employee_no" VARCHAR(50),
    "department" VARCHAR(100),
    "title" VARCHAR(100),
    "subjects" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teacher_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "display_name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "is_system" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "module" VARCHAR(50) NOT NULL,
    "module_name" VARCHAR(100),
    "action" VARCHAR(50) NOT NULL,
    "description" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "role_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" SERIAL NOT NULL,
    "role_id" INTEGER NOT NULL,
    "permission_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grades" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "icon" VARCHAR(100),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "textbooks" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "publisher" VARCHAR(100),
    "description" TEXT,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "textbooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "template_type" VARCHAR(20) NOT NULL DEFAULT 'whole_book',
    "grade_id" INTEGER NOT NULL,
    "subject_id" INTEGER NOT NULL,
    "textbook_id" INTEGER,
    "cover_url" VARCHAR(500),
    "description" TEXT,
    "status" INTEGER NOT NULL DEFAULT 0,
    "default_knowledge_base_id" INTEGER,
    "default_prompt_id" INTEGER,
    "default_ai_model_id" INTEGER,
    "default_practice_strategy" TEXT,
    "default_exam_strategy" TEXT,
    "teaching_goals" TEXT,
    "teaching_focus" TEXT,
    "teaching_difficulties" TEXT,
    "suggested_hours" INTEGER,
    "suggested_weeks" INTEGER,
    "suggested_learning_path" TEXT,
    "suggested_practice_count" INTEGER,
    "suggested_exam_count" INTEGER,
    "estimated_study_hours" DOUBLE PRECISION,
    "difficulty_level" VARCHAR(50),
    "ai_generated_plan" JSONB,
    "ai_plan_generated_at" TIMESTAMP(3),
    "is_free" INTEGER NOT NULL DEFAULT 0,
    "price" DECIMAL(10,2),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "course_type_prompt_id" INTEGER,
    "subject_prompt_id" INTEGER,
    "output_format_prompt_id" INTEGER,
    "prompt_version" VARCHAR(20),

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_generation_prompts" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "template_type" VARCHAR(20),
    "subject_id" INTEGER,
    "grade_stage" VARCHAR(20),
    "category" VARCHAR(30) NOT NULL DEFAULT 'course_type',
    "version" VARCHAR(20) NOT NULL DEFAULT 'V1.0',
    "prompt_content" TEXT NOT NULL,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "description" VARCHAR(500),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_generation_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chapters" (
    "id" SERIAL NOT NULL,
    "course_id" INTEGER NOT NULL,
    "parent_id" INTEGER,
    "grade_id" INTEGER,
    "subject_id" INTEGER,
    "textbook_id" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "content" TEXT,
    "lesson_content" JSONB,
    "type" VARCHAR(20) NOT NULL DEFAULT 'lesson',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "duration_minutes" INTEGER,
    "is_free" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chapters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_points" (
    "id" SERIAL NOT NULL,
    "chapter_id" INTEGER NOT NULL,
    "parent_id" INTEGER,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "difficulty" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classes" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "grade_id" INTEGER NOT NULL,
    "school_year" VARCHAR(20),
    "description" VARCHAR(500),
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_students" (
    "id" SERIAL NOT NULL,
    "class_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "seat_no" INTEGER,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_teachers" (
    "id" SERIAL NOT NULL,
    "class_id" INTEGER NOT NULL,
    "teacher_id" INTEGER NOT NULL,
    "role" VARCHAR(20) NOT NULL DEFAULT 'head_teacher',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_bases" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "grade_id" INTEGER,
    "subject_id" INTEGER,
    "textbook_id" INTEGER,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "status" INTEGER NOT NULL DEFAULT 0,
    "version" VARCHAR(20),
    "prompt_name" VARCHAR(200),
    "total_chunks" INTEGER NOT NULL DEFAULT 0,
    "total_size_bytes" BIGINT NOT NULL DEFAULT 0,
    "parse_status" INTEGER NOT NULL DEFAULT 0,
    "embedding_status" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_bases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_documents" (
    "id" SERIAL NOT NULL,
    "knowledge_base_id" INTEGER NOT NULL,
    "file_name" VARCHAR(500) NOT NULL,
    "file_type" VARCHAR(20) NOT NULL,
    "file_size_bytes" INTEGER NOT NULL,
    "file_path" VARCHAR(1000) NOT NULL,
    "file_hash" VARCHAR(64) NOT NULL,
    "chunk_status" INTEGER NOT NULL DEFAULT 0,
    "total_chunks" INTEGER NOT NULL DEFAULT 0,
    "total_pages" INTEGER NOT NULL DEFAULT 0,
    "total_sheets" INTEGER NOT NULL DEFAULT 0,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "failure_reason" VARCHAR(500),
    "quality_status" INTEGER NOT NULL DEFAULT 0,
    "quality_checked_at" TIMESTAMP(3),
    "uploaded_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_chunks" (
    "id" SERIAL NOT NULL,
    "document_id" INTEGER NOT NULL,
    "chunk_index" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "content_hash" VARCHAR(64) NOT NULL,
    "token_count" INTEGER NOT NULL DEFAULT 0,
    "block_id_range" JSONB,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_contents" (
    "id" SERIAL NOT NULL,
    "document_id" INTEGER NOT NULL,
    "knowledge_base_id" INTEGER NOT NULL,
    "content_type" VARCHAR(20) NOT NULL,
    "page_number" INTEGER,
    "sheet_name" VARCHAR(200),
    "row_index" INTEGER,
    "section_index" INTEGER,
    "title" VARCHAR(500),
    "content" TEXT NOT NULL,
    "char_count" INTEGER NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_contents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_blocks" (
    "id" SERIAL NOT NULL,
    "document_id" INTEGER NOT NULL,
    "knowledge_base_id" INTEGER NOT NULL,
    "block_index" INTEGER NOT NULL,
    "block_type" VARCHAR(30) NOT NULL,
    "content" TEXT NOT NULL,
    "normalized_content" TEXT NOT NULL,
    "is_preview_visible" BOOLEAN NOT NULL DEFAULT true,
    "is_rag_eligible" BOOLEAN NOT NULL DEFAULT true,
    "quality_level" VARCHAR(10) NOT NULL DEFAULT 'PASS',
    "issue_reasons" JSONB,
    "stats" JSONB,
    "source" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_embeddings" (
    "id" SERIAL NOT NULL,
    "chunk_id" INTEGER NOT NULL,
    "vector_id" VARCHAR(200) NOT NULL,
    "embedding_model" VARCHAR(100) NOT NULL,
    "dimension" INTEGER NOT NULL DEFAULT 1536,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_outlines" (
    "id" SERIAL NOT NULL,
    "document_id" INTEGER NOT NULL,
    "chapter_no" INTEGER NOT NULL,
    "chapter_label" TEXT NOT NULL,
    "chapter_title" VARCHAR(200) NOT NULL,
    "chunk_start_index" INTEGER,
    "chunk_end_index" INTEGER,
    "page_start" INTEGER,
    "page_end" INTEGER,
    "source_text" TEXT,
    "confidence" VARCHAR(20) NOT NULL DEFAULT 'high',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_outlines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_sections" (
    "id" SERIAL NOT NULL,
    "outline_id" INTEGER NOT NULL,
    "section_no" VARCHAR(20) NOT NULL,
    "section_title" VARCHAR(200) NOT NULL,
    "page_number" INTEGER,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_base_permissions" (
    "id" SERIAL NOT NULL,
    "knowledge_base_id" INTEGER NOT NULL,
    "grant_type" VARCHAR(20) NOT NULL,
    "grant_id" INTEGER NOT NULL,
    "permission_level" VARCHAR(20) NOT NULL,
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_base_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_base_instructions" (
    "id" SERIAL NOT NULL,
    "knowledge_base_id" INTEGER NOT NULL,
    "instruction_id" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_default" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_base_instructions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_prompts" (
    "id" SERIAL NOT NULL,
    "knowledge_base_id" INTEGER,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "system_prompt" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "constraints" JSONB,
    "temperature" DECIMAL(2,1) DEFAULT 0.7,
    "max_tokens" INTEGER DEFAULT 2048,
    "current_version_id" INTEGER,
    "status" INTEGER NOT NULL DEFAULT 0,
    "rollback_from" INTEGER,
    "rollback_reason" VARCHAR(500),
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_prompt_versions" (
    "id" SERIAL NOT NULL,
    "prompt_id" INTEGER NOT NULL,
    "version" VARCHAR(20) NOT NULL,
    "system_prompt" TEXT NOT NULL,
    "constraints" JSONB,
    "temperature" DECIMAL(2,1),
    "max_tokens" INTEGER,
    "change_log" VARCHAR(500),
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_prompt_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_models" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "display_name" VARCHAR(200),
    "provider" VARCHAR(50) NOT NULL,
    "model_code" VARCHAR(100) NOT NULL,
    "encrypted_api_key" VARCHAR(500) NOT NULL,
    "api_endpoint" VARCHAR(500),
    "max_tokens_limit" INTEGER NOT NULL,
    "token_price_input" DECIMAL(10,6),
    "token_price_output" DECIMAL(10,6),
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "connection_status" INTEGER NOT NULL DEFAULT 0,
    "last_tested_at" TIMESTAMP(3),
    "usage_tag" VARCHAR(50),
    "temperature" DECIMAL(3,2) DEFAULT 0.3,
    "top_p" DECIMAL(3,2) DEFAULT 1.0,
    "timeout_ms" INTEGER NOT NULL DEFAULT 15000,
    "allow_student_select" INTEGER NOT NULL DEFAULT 0,
    "is_default" INTEGER NOT NULL DEFAULT 0,
    "fallback_model_id" INTEGER,
    "system_prompt" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "course_template_id" INTEGER,
    "grade_id" INTEGER,
    "subject_id" INTEGER,
    "textbook_id" INTEGER,
    "cover_url" VARCHAR(500),
    "status" INTEGER NOT NULL DEFAULT 0,
    "start_date" TIMESTAMP(3),
    "end_date" TIMESTAMP(3),
    "tested_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_courses" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "course_id" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_knowledge_bases" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "knowledge_base_id" INTEGER NOT NULL,
    "is_primary" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_knowledge_bases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_prompts" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "prompt_id" INTEGER NOT NULL,
    "prompt_version_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_models" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "model_id" INTEGER NOT NULL,
    "model_config" JSONB,
    "is_active" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_classes" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "class_id" INTEGER NOT NULL,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_students" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "status" INTEGER NOT NULL DEFAULT 1,
    "assigned_by_id" INTEGER NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_teachers" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "teacher_id" INTEGER NOT NULL,
    "role" VARCHAR(20) NOT NULL DEFAULT 'editor',
    "assigned_by_id" INTEGER NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_sessions" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "project_id" INTEGER,
    "title" VARCHAR(200),
    "subject_id" INTEGER,
    "subject" VARCHAR(50),
    "grade" VARCHAR(50),
    "selected_kb_ids" VARCHAR(500),
    "selected_model_id" INTEGER,
    "total_messages" INTEGER NOT NULL DEFAULT 0,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "status" INTEGER NOT NULL DEFAULT 1,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" SERIAL NOT NULL,
    "session_id" INTEGER NOT NULL,
    "role" VARCHAR(10) NOT NULL,
    "content" TEXT NOT NULL,
    "attachments" JSONB,
    "content_type" VARCHAR(20),
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "latency_ms" INTEGER,
    "sequence" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_sessions_v2" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "subject" VARCHAR(50) NOT NULL,
    "knowledge_base_id" INTEGER,
    "total_messages" INTEGER NOT NULL DEFAULT 0,
    "status" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_sessions_v2_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages_v2" (
    "id" SERIAL NOT NULL,
    "session_id" INTEGER NOT NULL,
    "role" VARCHAR(10) NOT NULL,
    "content" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_v2_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_banks" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "subject_id" INTEGER,
    "grade_id" INTEGER,
    "total_questions" INTEGER NOT NULL DEFAULT 0,
    "status" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_banks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" SERIAL NOT NULL,
    "question_bank_id" INTEGER NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "title" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "analysis" TEXT,
    "correct_answer" TEXT NOT NULL,
    "difficulty" INTEGER NOT NULL DEFAULT 1,
    "score" DECIMAL(5,1) DEFAULT 1.0,
    "status" INTEGER NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" INTEGER NOT NULL,
    "chapter_id" INTEGER,
    "knowledge_point_id" INTEGER,
    "grade_id" INTEGER,
    "subject_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_knowledge_points" (
    "id" SERIAL NOT NULL,
    "question_id" INTEGER NOT NULL,
    "knowledge_point_id" INTEGER NOT NULL,
    "weight" DECIMAL(3,2) DEFAULT 1.0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_knowledge_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_options" (
    "id" SERIAL NOT NULL,
    "question_id" INTEGER NOT NULL,
    "label" VARCHAR(10) NOT NULL,
    "content" TEXT NOT NULL,
    "is_correct" INTEGER NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_goals" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "goal_type" VARCHAR(20) NOT NULL,
    "target_value" VARCHAR(200),
    "deadline" TIMESTAMP(3),
    "is_achieved" INTEGER NOT NULL DEFAULT 0,
    "achieved_at" TIMESTAMP(3),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_plans" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "plan_type" VARCHAR(20) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "status" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_tasks" (
    "id" SERIAL NOT NULL,
    "plan_id" INTEGER,
    "user_id" INTEGER NOT NULL,
    "project_id" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "task_type" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "progress" DECIMAL(5,2) DEFAULT 0,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "due_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_records" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "project_id" INTEGER,
    "study_task_id" INTEGER,
    "chat_session_id" INTEGER,
    "wrong_question_id" INTEGER,
    "activity_type" VARCHAR(30) NOT NULL,
    "duration_minutes" INTEGER NOT NULL DEFAULT 0,
    "content_id" INTEGER,
    "content_type" VARCHAR(30),
    "score" DECIMAL(5,2),
    "result" JSONB,
    "record_date" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wrong_questions" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "question_id" INTEGER NOT NULL,
    "project_id" INTEGER,
    "source_type" VARCHAR(20) NOT NULL,
    "source_id" INTEGER,
    "user_answer" TEXT NOT NULL,
    "correct_answer" TEXT NOT NULL,
    "error_reason" VARCHAR(50),
    "error_reason_detail" TEXT,
    "difficulty" INTEGER,
    "wrong_count" INTEGER NOT NULL DEFAULT 1,
    "is_mastered" INTEGER NOT NULL DEFAULT 0,
    "mastered_at" TIMESTAMP(3),
    "last_wrong_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wrong_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wrong_question_reviews" (
    "id" SERIAL NOT NULL,
    "wrong_question_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "review_result" INTEGER NOT NULL,
    "duration_seconds" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wrong_question_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_portraits" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "weak_points" JSONB,
    "strong_points" JSONB,
    "error_patterns" JSONB,
    "learning_habits" JSONB,
    "subject_analysis" JSONB,
    "ai_summary" TEXT,
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_portraits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_growths" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "total_points" INTEGER NOT NULL DEFAULT 0,
    "current_level" INTEGER NOT NULL DEFAULT 1,
    "tree_stage" VARCHAR(20) NOT NULL DEFAULT 'seed',
    "streak_days" INTEGER NOT NULL DEFAULT 0,
    "max_streak_days" INTEGER NOT NULL DEFAULT 0,
    "last_active_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_growths_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_cards" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "task_id" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "target_type" VARCHAR(30),
    "target_value" INTEGER,
    "status" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "action_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_card_records" (
    "id" SERIAL NOT NULL,
    "action_card_id" INTEGER NOT NULL,
    "record_date" TIMESTAMP(3) NOT NULL,
    "progress_value" INTEGER NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "action_card_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reflection_cards" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "task_id" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "questions" JSONB NOT NULL,
    "status" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reflection_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reflection_records" (
    "id" SERIAL NOT NULL,
    "reflection_card_id" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "sentiment" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reflection_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_reports" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "report_type" VARCHAR(10) NOT NULL,
    "report_date" TIMESTAMP(3) NOT NULL,
    "week_start" TIMESTAMP(3),
    "week_end" TIMESTAMP(3),
    "month" INTEGER,
    "year" INTEGER,
    "total_duration_minutes" INTEGER NOT NULL DEFAULT 0,
    "practice_count" INTEGER NOT NULL DEFAULT 0,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "wrong_count" INTEGER NOT NULL DEFAULT 0,
    "accuracy" DECIMAL(5,2),
    "new_wrong_count" INTEGER NOT NULL DEFAULT 0,
    "mastered_count" INTEGER NOT NULL DEFAULT 0,
    "growth_points_earned" INTEGER NOT NULL DEFAULT 0,
    "ai_ask_count" INTEGER NOT NULL DEFAULT 0,
    "sunshine_index" INTEGER,
    "summary" TEXT,
    "raw_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "study_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_usages" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "project_id" INTEGER,
    "model_id" INTEGER,
    "session_id" INTEGER,
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_tokens" INTEGER NOT NULL DEFAULT 0,
    "cost" DECIMAL(12,6),
    "usage_date" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_usages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "login_type" VARCHAR(20) NOT NULL,
    "ip_address" VARCHAR(45) NOT NULL,
    "user_agent" VARCHAR(500),
    "device_id" VARCHAR(100),
    "status" INTEGER NOT NULL,
    "fail_reason" VARCHAR(200),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "audit_type" VARCHAR(30) NOT NULL,
    "target_type" VARCHAR(50) NOT NULL,
    "target_id" INTEGER NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "before_value" JSONB,
    "after_value" JSONB,
    "ip_address" VARCHAR(45),
    "is_suspicious" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE INDEX "users_phone_idx" ON "users"("phone");

-- CreateIndex
CREATE INDEX "users_created_at_idx" ON "users"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_user_id_key" ON "student_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "parent_profiles_user_id_key" ON "parent_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "parent_children_parent_id_child_id_key" ON "parent_children"("parent_id", "child_id");

-- CreateIndex
CREATE UNIQUE INDEX "teacher_profiles_user_id_key" ON "teacher_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE INDEX "permissions_module_idx" ON "permissions"("module");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_id_key" ON "user_roles"("user_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "grades_code_key" ON "grades"("code");

-- CreateIndex
CREATE INDEX "grades_sort_order_idx" ON "grades"("sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_code_key" ON "subjects"("code");

-- CreateIndex
CREATE INDEX "subjects_sort_order_idx" ON "subjects"("sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "textbooks_name_key" ON "textbooks"("name");

-- CreateIndex
CREATE INDEX "courses_grade_id_subject_id_idx" ON "courses"("grade_id", "subject_id");

-- CreateIndex
CREATE INDEX "courses_status_idx" ON "courses"("status");

-- CreateIndex
CREATE UNIQUE INDEX "course_generation_prompts_code_key" ON "course_generation_prompts"("code");

-- CreateIndex
CREATE INDEX "course_generation_prompts_category_idx" ON "course_generation_prompts"("category");

-- CreateIndex
CREATE INDEX "course_generation_prompts_template_type_idx" ON "course_generation_prompts"("template_type");

-- CreateIndex
CREATE INDEX "course_generation_prompts_is_active_idx" ON "course_generation_prompts"("is_active");

-- CreateIndex
CREATE INDEX "chapters_course_id_idx" ON "chapters"("course_id");

-- CreateIndex
CREATE INDEX "chapters_parent_id_idx" ON "chapters"("parent_id");

-- CreateIndex
CREATE INDEX "chapters_grade_id_subject_id_idx" ON "chapters"("grade_id", "subject_id");

-- CreateIndex
CREATE INDEX "knowledge_points_chapter_id_idx" ON "knowledge_points"("chapter_id");

-- CreateIndex
CREATE INDEX "knowledge_points_parent_id_idx" ON "knowledge_points"("parent_id");

-- CreateIndex
CREATE INDEX "classes_grade_id_idx" ON "classes"("grade_id");

-- CreateIndex
CREATE INDEX "class_students_student_id_idx" ON "class_students"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_students_class_id_student_id_key" ON "class_students"("class_id", "student_id");

-- CreateIndex
CREATE INDEX "class_teachers_teacher_id_idx" ON "class_teachers"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_teachers_class_id_teacher_id_key" ON "class_teachers"("class_id", "teacher_id");

-- CreateIndex
CREATE INDEX "knowledge_bases_created_by_id_idx" ON "knowledge_bases"("created_by_id");

-- CreateIndex
CREATE INDEX "knowledge_bases_is_active_idx" ON "knowledge_bases"("is_active");

-- CreateIndex
CREATE INDEX "knowledge_bases_grade_id_subject_id_idx" ON "knowledge_bases"("grade_id", "subject_id");

-- CreateIndex
CREATE INDEX "knowledge_documents_knowledge_base_id_idx" ON "knowledge_documents"("knowledge_base_id");

-- CreateIndex
CREATE INDEX "knowledge_documents_file_hash_idx" ON "knowledge_documents"("file_hash");

-- CreateIndex
CREATE INDEX "knowledge_chunks_document_id_idx" ON "knowledge_chunks"("document_id");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_chunks_document_id_chunk_index_key" ON "knowledge_chunks"("document_id", "chunk_index");

-- CreateIndex
CREATE INDEX "document_contents_document_id_idx" ON "document_contents"("document_id");

-- CreateIndex
CREATE INDEX "document_contents_document_id_content_type_idx" ON "document_contents"("document_id", "content_type");

-- CreateIndex
CREATE INDEX "document_blocks_document_id_idx" ON "document_blocks"("document_id");

-- CreateIndex
CREATE INDEX "document_blocks_document_id_block_index_idx" ON "document_blocks"("document_id", "block_index");

-- CreateIndex
CREATE INDEX "document_blocks_document_id_block_type_idx" ON "document_blocks"("document_id", "block_type");

-- CreateIndex
CREATE INDEX "document_blocks_document_id_is_preview_visible_idx" ON "document_blocks"("document_id", "is_preview_visible");

-- CreateIndex
CREATE INDEX "document_blocks_document_id_is_rag_eligible_idx" ON "document_blocks"("document_id", "is_rag_eligible");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_embeddings_chunk_id_key" ON "knowledge_embeddings"("chunk_id");

-- CreateIndex
CREATE INDEX "knowledge_embeddings_vector_id_idx" ON "knowledge_embeddings"("vector_id");

-- CreateIndex
CREATE INDEX "document_outlines_document_id_idx" ON "document_outlines"("document_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_outlines_document_id_chapter_no_key" ON "document_outlines"("document_id", "chapter_no");

-- CreateIndex
CREATE INDEX "document_sections_outline_id_idx" ON "document_sections"("outline_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_sections_outline_id_section_no_key" ON "document_sections"("outline_id", "section_no");

-- CreateIndex
CREATE INDEX "knowledge_base_permissions_knowledge_base_id_idx" ON "knowledge_base_permissions"("knowledge_base_id");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_base_permissions_knowledge_base_id_grant_type_gra_key" ON "knowledge_base_permissions"("knowledge_base_id", "grant_type", "grant_id");

-- CreateIndex
CREATE INDEX "knowledge_base_instructions_knowledge_base_id_idx" ON "knowledge_base_instructions"("knowledge_base_id");

-- CreateIndex
CREATE INDEX "knowledge_base_instructions_instruction_id_idx" ON "knowledge_base_instructions"("instruction_id");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_base_instructions_knowledge_base_id_instruction_i_key" ON "knowledge_base_instructions"("knowledge_base_id", "instruction_id");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_prompts_knowledge_base_id_key" ON "knowledge_prompts"("knowledge_base_id");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_prompts_current_version_id_key" ON "knowledge_prompts"("current_version_id");

-- CreateIndex
CREATE INDEX "knowledge_prompts_created_by_id_idx" ON "knowledge_prompts"("created_by_id");

-- CreateIndex
CREATE INDEX "knowledge_prompts_status_idx" ON "knowledge_prompts"("status");

-- CreateIndex
CREATE INDEX "knowledge_prompt_versions_prompt_id_idx" ON "knowledge_prompt_versions"("prompt_id");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_prompt_versions_prompt_id_version_key" ON "knowledge_prompt_versions"("prompt_id", "version");

-- CreateIndex
CREATE INDEX "ai_models_is_active_idx" ON "ai_models"("is_active");

-- CreateIndex
CREATE INDEX "projects_created_by_id_idx" ON "projects"("created_by_id");

-- CreateIndex
CREATE INDEX "projects_status_idx" ON "projects"("status");

-- CreateIndex
CREATE INDEX "projects_grade_id_subject_id_idx" ON "projects"("grade_id", "subject_id");

-- CreateIndex
CREATE INDEX "project_courses_course_id_idx" ON "project_courses"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_courses_project_id_course_id_key" ON "project_courses"("project_id", "course_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_knowledge_bases_project_id_knowledge_base_id_key" ON "project_knowledge_bases"("project_id", "knowledge_base_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_prompts_project_id_prompt_id_key" ON "project_prompts"("project_id", "prompt_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_models_project_id_model_id_key" ON "project_models"("project_id", "model_id");

-- CreateIndex
CREATE INDEX "project_classes_class_id_idx" ON "project_classes"("class_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_classes_project_id_class_id_key" ON "project_classes"("project_id", "class_id");

-- CreateIndex
CREATE INDEX "project_students_student_id_idx" ON "project_students"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_students_project_id_student_id_key" ON "project_students"("project_id", "student_id");

-- CreateIndex
CREATE INDEX "project_teachers_teacher_id_idx" ON "project_teachers"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_teachers_project_id_teacher_id_key" ON "project_teachers"("project_id", "teacher_id");

-- CreateIndex
CREATE INDEX "chat_sessions_user_id_idx" ON "chat_sessions"("user_id");

-- CreateIndex
CREATE INDEX "chat_sessions_created_at_idx" ON "chat_sessions"("created_at");

-- CreateIndex
CREATE INDEX "chat_messages_session_id_idx" ON "chat_messages"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "chat_messages_session_id_sequence_key" ON "chat_messages"("session_id", "sequence");

-- CreateIndex
CREATE INDEX "chat_sessions_v2_user_id_idx" ON "chat_sessions_v2"("user_id");

-- CreateIndex
CREATE INDEX "chat_sessions_v2_created_at_idx" ON "chat_sessions_v2"("created_at");

-- CreateIndex
CREATE INDEX "chat_messages_v2_session_id_idx" ON "chat_messages_v2"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "chat_messages_v2_session_id_sequence_key" ON "chat_messages_v2"("session_id", "sequence");

-- CreateIndex
CREATE INDEX "question_banks_subject_id_grade_id_idx" ON "question_banks"("subject_id", "grade_id");

-- CreateIndex
CREATE INDEX "questions_question_bank_id_idx" ON "questions"("question_bank_id");

-- CreateIndex
CREATE INDEX "questions_type_idx" ON "questions"("type");

-- CreateIndex
CREATE INDEX "questions_difficulty_idx" ON "questions"("difficulty");

-- CreateIndex
CREATE INDEX "questions_chapter_id_idx" ON "questions"("chapter_id");

-- CreateIndex
CREATE INDEX "questions_grade_id_subject_id_idx" ON "questions"("grade_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_knowledge_points_question_id_knowledge_point_id_key" ON "question_knowledge_points"("question_id", "knowledge_point_id");

-- CreateIndex
CREATE INDEX "question_options_question_id_idx" ON "question_options"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "question_options_question_id_label_key" ON "question_options"("question_id", "label");

-- CreateIndex
CREATE INDEX "learning_goals_user_id_goal_type_idx" ON "learning_goals"("user_id", "goal_type");

-- CreateIndex
CREATE INDEX "study_plans_user_id_plan_type_idx" ON "study_plans"("user_id", "plan_type");

-- CreateIndex
CREATE INDEX "study_plans_start_date_end_date_idx" ON "study_plans"("start_date", "end_date");

-- CreateIndex
CREATE INDEX "study_tasks_user_id_status_idx" ON "study_tasks"("user_id", "status");

-- CreateIndex
CREATE INDEX "study_tasks_plan_id_idx" ON "study_tasks"("plan_id");

-- CreateIndex
CREATE INDEX "study_tasks_project_id_idx" ON "study_tasks"("project_id");

-- CreateIndex
CREATE INDEX "study_records_user_id_record_date_idx" ON "study_records"("user_id", "record_date");

-- CreateIndex
CREATE INDEX "study_records_activity_type_idx" ON "study_records"("activity_type");

-- CreateIndex
CREATE INDEX "study_records_study_task_id_idx" ON "study_records"("study_task_id");

-- CreateIndex
CREATE INDEX "study_records_chat_session_id_idx" ON "study_records"("chat_session_id");

-- CreateIndex
CREATE INDEX "study_records_wrong_question_id_idx" ON "study_records"("wrong_question_id");

-- CreateIndex
CREATE INDEX "wrong_questions_user_id_is_mastered_last_wrong_at_idx" ON "wrong_questions"("user_id", "is_mastered", "last_wrong_at");

-- CreateIndex
CREATE INDEX "wrong_questions_error_reason_idx" ON "wrong_questions"("error_reason");

-- CreateIndex
CREATE UNIQUE INDEX "wrong_questions_user_id_question_id_key" ON "wrong_questions"("user_id", "question_id");

-- CreateIndex
CREATE INDEX "wrong_question_reviews_wrong_question_id_idx" ON "wrong_question_reviews"("wrong_question_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_portraits_user_id_key" ON "student_portraits"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_growths_user_id_key" ON "student_growths"("user_id");

-- CreateIndex
CREATE INDEX "action_cards_user_id_status_idx" ON "action_cards"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "action_card_records_action_card_id_record_date_key" ON "action_card_records"("action_card_id", "record_date");

-- CreateIndex
CREATE INDEX "reflection_cards_user_id_status_idx" ON "reflection_cards"("user_id", "status");

-- CreateIndex
CREATE INDEX "reflection_records_reflection_card_id_idx" ON "reflection_records"("reflection_card_id");

-- CreateIndex
CREATE INDEX "study_reports_user_id_report_type_idx" ON "study_reports"("user_id", "report_type");

-- CreateIndex
CREATE INDEX "study_reports_report_date_idx" ON "study_reports"("report_date");

-- CreateIndex
CREATE UNIQUE INDEX "study_reports_user_id_report_type_report_date_key" ON "study_reports"("user_id", "report_type", "report_date");

-- CreateIndex
CREATE INDEX "token_usages_usage_date_idx" ON "token_usages"("usage_date");

-- CreateIndex
CREATE INDEX "token_usages_project_id_usage_date_idx" ON "token_usages"("project_id", "usage_date");

-- CreateIndex
CREATE INDEX "token_usages_user_id_usage_date_idx" ON "token_usages"("user_id", "usage_date");

-- CreateIndex
CREATE INDEX "login_logs_user_id_created_at_idx" ON "login_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "login_logs_created_at_idx" ON "login_logs"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_audit_type_idx" ON "audit_logs"("audit_type");

-- CreateIndex
CREATE INDEX "audit_logs_target_type_target_id_idx" ON "audit_logs"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_profiles" ADD CONSTRAINT "parent_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_children" ADD CONSTRAINT "parent_children_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_children" ADD CONSTRAINT "parent_children_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_profiles" ADD CONSTRAINT "teacher_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_textbook_id_fkey" FOREIGN KEY ("textbook_id") REFERENCES "textbooks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_course_type_prompt_id_fkey" FOREIGN KEY ("course_type_prompt_id") REFERENCES "course_generation_prompts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_subject_prompt_id_fkey" FOREIGN KEY ("subject_prompt_id") REFERENCES "course_generation_prompts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_output_format_prompt_id_fkey" FOREIGN KEY ("output_format_prompt_id") REFERENCES "course_generation_prompts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_generation_prompts" ADD CONSTRAINT "course_generation_prompts_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_textbook_id_fkey" FOREIGN KEY ("textbook_id") REFERENCES "textbooks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_points" ADD CONSTRAINT "knowledge_points_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_points" ADD CONSTRAINT "knowledge_points_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "knowledge_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_students" ADD CONSTRAINT "class_students_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_students" ADD CONSTRAINT "class_students_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_teachers" ADD CONSTRAINT "class_teachers_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_teachers" ADD CONSTRAINT "class_teachers_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_bases" ADD CONSTRAINT "knowledge_bases_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_bases" ADD CONSTRAINT "knowledge_bases_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_bases" ADD CONSTRAINT "knowledge_bases_textbook_id_fkey" FOREIGN KEY ("textbook_id") REFERENCES "textbooks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_bases" ADD CONSTRAINT "knowledge_bases_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_contents" ADD CONSTRAINT "document_contents_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_blocks" ADD CONSTRAINT "document_blocks_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_embeddings" ADD CONSTRAINT "knowledge_embeddings_chunk_id_fkey" FOREIGN KEY ("chunk_id") REFERENCES "knowledge_chunks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_outlines" ADD CONSTRAINT "document_outlines_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_sections" ADD CONSTRAINT "document_sections_outline_id_fkey" FOREIGN KEY ("outline_id") REFERENCES "document_outlines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_base_permissions" ADD CONSTRAINT "knowledge_base_permissions_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_base_permissions" ADD CONSTRAINT "knowledge_base_permissions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_base_instructions" ADD CONSTRAINT "knowledge_base_instructions_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_base_instructions" ADD CONSTRAINT "knowledge_base_instructions_instruction_id_fkey" FOREIGN KEY ("instruction_id") REFERENCES "knowledge_prompts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_prompts" ADD CONSTRAINT "knowledge_prompts_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "knowledge_bases"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_prompts" ADD CONSTRAINT "knowledge_prompts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_prompts" ADD CONSTRAINT "knowledge_prompts_current_version_id_fkey" FOREIGN KEY ("current_version_id") REFERENCES "knowledge_prompt_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_prompt_versions" ADD CONSTRAINT "knowledge_prompt_versions_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "knowledge_prompts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_prompt_versions" ADD CONSTRAINT "knowledge_prompt_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_models" ADD CONSTRAINT "ai_models_fallback_model_id_fkey" FOREIGN KEY ("fallback_model_id") REFERENCES "ai_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_textbook_id_fkey" FOREIGN KEY ("textbook_id") REFERENCES "textbooks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_courses" ADD CONSTRAINT "project_courses_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_courses" ADD CONSTRAINT "project_courses_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_knowledge_bases" ADD CONSTRAINT "project_knowledge_bases_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_knowledge_bases" ADD CONSTRAINT "project_knowledge_bases_knowledge_base_id_fkey" FOREIGN KEY ("knowledge_base_id") REFERENCES "knowledge_bases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_prompts" ADD CONSTRAINT "project_prompts_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_prompts" ADD CONSTRAINT "project_prompts_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "knowledge_prompts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_models" ADD CONSTRAINT "project_models_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_models" ADD CONSTRAINT "project_models_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "ai_models"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_classes" ADD CONSTRAINT "project_classes_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_classes" ADD CONSTRAINT "project_classes_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_students" ADD CONSTRAINT "project_students_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_students" ADD CONSTRAINT "project_students_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_students" ADD CONSTRAINT "project_students_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_teachers" ADD CONSTRAINT "project_teachers_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_teachers" ADD CONSTRAINT "project_teachers_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_teachers" ADD CONSTRAINT "project_teachers_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_selected_model_id_fkey" FOREIGN KEY ("selected_model_id") REFERENCES "ai_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_sessions_v2" ADD CONSTRAINT "chat_sessions_v2_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages_v2" ADD CONSTRAINT "chat_messages_v2_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "chat_sessions_v2"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_banks" ADD CONSTRAINT "question_banks_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_banks" ADD CONSTRAINT "question_banks_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_banks" ADD CONSTRAINT "question_banks_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_question_bank_id_fkey" FOREIGN KEY ("question_bank_id") REFERENCES "question_banks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_knowledge_points" ADD CONSTRAINT "question_knowledge_points_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_knowledge_points" ADD CONSTRAINT "question_knowledge_points_knowledge_point_id_fkey" FOREIGN KEY ("knowledge_point_id") REFERENCES "knowledge_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_options" ADD CONSTRAINT "question_options_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_goals" ADD CONSTRAINT "learning_goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_tasks" ADD CONSTRAINT "study_tasks_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "study_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_tasks" ADD CONSTRAINT "study_tasks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_tasks" ADD CONSTRAINT "study_tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_records" ADD CONSTRAINT "study_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_records" ADD CONSTRAINT "study_records_study_task_id_fkey" FOREIGN KEY ("study_task_id") REFERENCES "study_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_records" ADD CONSTRAINT "study_records_chat_session_id_fkey" FOREIGN KEY ("chat_session_id") REFERENCES "chat_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_records" ADD CONSTRAINT "study_records_wrong_question_id_fkey" FOREIGN KEY ("wrong_question_id") REFERENCES "wrong_questions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wrong_questions" ADD CONSTRAINT "wrong_questions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wrong_questions" ADD CONSTRAINT "wrong_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wrong_question_reviews" ADD CONSTRAINT "wrong_question_reviews_wrong_question_id_fkey" FOREIGN KEY ("wrong_question_id") REFERENCES "wrong_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wrong_question_reviews" ADD CONSTRAINT "wrong_question_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_portraits" ADD CONSTRAINT "student_portraits_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_growths" ADD CONSTRAINT "student_growths_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_cards" ADD CONSTRAINT "action_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_cards" ADD CONSTRAINT "action_cards_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "study_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_card_records" ADD CONSTRAINT "action_card_records_action_card_id_fkey" FOREIGN KEY ("action_card_id") REFERENCES "action_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reflection_cards" ADD CONSTRAINT "reflection_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reflection_cards" ADD CONSTRAINT "reflection_cards_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "study_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reflection_records" ADD CONSTRAINT "reflection_records_reflection_card_id_fkey" FOREIGN KEY ("reflection_card_id") REFERENCES "reflection_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_reports" ADD CONSTRAINT "study_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_usages" ADD CONSTRAINT "token_usages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_usages" ADD CONSTRAINT "token_usages_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_usages" ADD CONSTRAINT "token_usages_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "ai_models"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_logs" ADD CONSTRAINT "login_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

