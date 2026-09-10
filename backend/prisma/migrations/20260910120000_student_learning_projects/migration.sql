CREATE TABLE "student_learning_projects" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "name" VARCHAR(80) NOT NULL,
  "kb_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "requirements" VARCHAR(2000) NOT NULL DEFAULT '',
  "version" INTEGER NOT NULL DEFAULT 1,
  "request_key" VARCHAR(100) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "student_learning_projects_id_user_id_key" ON "student_learning_projects"("id", "user_id");
CREATE UNIQUE INDEX "student_learning_projects_user_id_request_key_key" ON "student_learning_projects"("user_id", "request_key");
ALTER TABLE "chat_sessions" ADD COLUMN "learning_project_id" INTEGER;
ALTER TABLE "chat_sessions" ADD COLUMN "learning_requirements" VARCHAR(2000);
ALTER TABLE "chat_sessions" ADD COLUMN "create_request_key" VARCHAR(120);
ALTER TABLE "chat_sessions" ADD COLUMN "create_fingerprint" CHAR(64);
CREATE UNIQUE INDEX "chat_sessions_user_id_create_request_key_key" ON "chat_sessions"("user_id", "create_request_key");
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_learning_project_id_user_id_fkey"
  FOREIGN KEY ("learning_project_id", "user_id") REFERENCES "student_learning_projects"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
