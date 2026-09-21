CREATE TABLE "public"."home_coach_trial" (
  "id" TEXT PRIMARY KEY,
  "used" INTEGER NOT NULL DEFAULT 0,
  "messages" JSONB NOT NULL DEFAULT '[]',
  "request_id" TEXT,
  "lease" TEXT,
  "locked_until" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "home_coach_trial_expires_at_idx" ON "public"."home_coach_trial" ("expires_at");
CREATE TABLE "public"."home_coach_budget" (
  "id" TEXT PRIMARY KEY,
  "used" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "home_coach_budget_expires_at_idx" ON "public"."home_coach_budget" ("expires_at");
