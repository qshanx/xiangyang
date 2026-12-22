-- Empty by default. Only an explicit administrator action enables dispatch.
CREATE TABLE "public"."coach_illustration_policies" (
    "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
    "enabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_by" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "model_id" INTEGER,
    "route_revision" CHAR(64),
    "image_origin" VARCHAR(64)
);

-- Keep both limits enforceable across processes, restarts and application rollback.
CREATE TABLE "public"."coach_illustration_requests" (
    "reference" VARCHAR(85) PRIMARY KEY,
    "user_id" INTEGER NOT NULL,
    "usage_date" DATE NOT NULL,
    "site_slot" SMALLINT NOT NULL CHECK ("site_slot" BETWEEN 1 AND 64),
    "user_slot" SMALLINT NOT NULL CHECK ("user_slot" BETWEEN 1 AND 2),
    "claimed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "coach_illustration_requests_usage_date_site_slot_key"
    ON "public"."coach_illustration_requests" ("usage_date", "site_slot");
CREATE UNIQUE INDEX "coach_illustration_requests_usage_date_user_id_user_slot_key"
    ON "public"."coach_illustration_requests" ("usage_date", "user_id", "user_slot");
