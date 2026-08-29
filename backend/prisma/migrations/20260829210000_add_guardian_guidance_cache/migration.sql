-- GuardianGuidance 私有缓存：只保存输出白名单和输入摘要版本，绝不保存投影、提示词或学习证据。
CREATE TABLE "guardian_guidance_cache" (
  "id" SERIAL NOT NULL,
  "guardian_id" INTEGER NOT NULL,
  "learner_id" INTEGER NOT NULL,
  "input_version" CHAR(64) NOT NULL,
  "focus" VARCHAR(200) NOT NULL,
  "support_action" VARCHAR(200) NOT NULL,
  "communication_script" VARCHAR(300),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "guardian_guidance_cache_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "guardian_guidance_cache_input_version_key" UNIQUE ("guardian_id", "learner_id", "input_version")
);
