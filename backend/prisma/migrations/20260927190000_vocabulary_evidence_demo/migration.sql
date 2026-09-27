ALTER TABLE "public"."vocabulary_entries" ADD COLUMN "study_content" JSONB;
ALTER TABLE "public"."vocabulary_attempts" ADD COLUMN "evidence" JSONB;
CREATE TABLE "public"."vocabulary_demo_datasets" (
 "id" UUID PRIMARY KEY, "owner_user_id" INTEGER NOT NULL REFERENCES "public"."users"("id") ON DELETE RESTRICT,
 "batch_key" VARCHAR(100) NOT NULL, "grade" VARCHAR(50) NOT NULL, "edition" VARCHAR(100) NOT NULL, "volume" VARCHAR(50) NOT NULL,
 "seed" VARCHAR(100) NOT NULL, "content_hash" VARCHAR(64) NOT NULL, "status" VARCHAR(20) NOT NULL DEFAULT 'active',
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "vocabulary_demo_datasets_owner_user_id_batch_key_key" UNIQUE("owner_user_id", "batch_key"),
 CONSTRAINT "vocabulary_demo_dataset_status" CHECK ("status" IN ('active','disabled'))
);
CREATE TABLE "public"."vocabulary_demo_attempts" (
 "id" SERIAL PRIMARY KEY, "dataset_id" UUID NOT NULL REFERENCES "public"."vocabulary_demo_datasets"("id") ON DELETE RESTRICT,
 "entry_id" UUID NOT NULL REFERENCES "public"."vocabulary_entries"("id") ON DELETE RESTRICT,
 "sequence" INTEGER NOT NULL, "direction" VARCHAR(32) NOT NULL, "answer" TEXT NOT NULL, "verdict" VARCHAR(20) NOT NULL,
 "is_retry" BOOLEAN NOT NULL DEFAULT false, "evidence" JSONB NOT NULL, "created_at" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "vocabulary_demo_attempts_dataset_id_sequence_key" UNIQUE("dataset_id", "sequence"),
 CONSTRAINT "vocabulary_demo_direction" CHECK ("direction" IN ('english_to_chinese','chinese_to_english','context'))
);
CREATE INDEX "vocabulary_demo_attempts_dataset_id_entry_id_direction_created_at_idx" ON "public"."vocabulary_demo_attempts"("dataset_id","entry_id","direction","created_at");
CREATE INDEX "vocabulary_attempts_learner_entry_direction_time_idx" ON "public"."vocabulary_attempts"("learner_id","entry_id","direction","created_at");
