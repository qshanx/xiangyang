ALTER TABLE "public"."wrong_questions"
    ADD COLUMN "review_anchor_date" DATE,
    ADD COLUMN "review_cycle_id" INTEGER,
    ADD COLUMN "review_completed_through" INTEGER,
    ADD CONSTRAINT "wrong_questions_review_schedule_complete" CHECK (
        ("review_anchor_date" IS NULL AND "review_cycle_id" IS NULL AND "review_completed_through" IS NULL)
        OR
        ("review_anchor_date" IS NOT NULL AND "review_cycle_id" IS NOT NULL
            AND "review_completed_through" IS NOT NULL
            AND "review_cycle_id" > 0 AND "review_completed_through" IN (0, 3, 7))
    );
