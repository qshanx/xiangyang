CREATE TABLE "system_class_roster_eligibility_receipts" (
  "id" SERIAL NOT NULL,
  "audit_ref" VARCHAR(100) NOT NULL,
  "actor_ref" VARCHAR(50) NOT NULL,
  "class_id" INTEGER NOT NULL,
  "roster_revision" CHAR(64) NOT NULL,
  "decision" VARCHAR(10) NOT NULL,
  "reason_code" VARCHAR(40) NOT NULL,
  "request_id" VARCHAR(100) NOT NULL,
  "correlation_id" VARCHAR(100) NOT NULL,
  "occurred_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "system_class_roster_eligibility_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "system_class_roster_eligibility_receipts_audit_ref_key" UNIQUE ("audit_ref"),
  CONSTRAINT "system_class_roster_eligibility_receipts_actor_ref_check" CHECK ("actor_ref" = 'system:periodic-summary'),
  CONSTRAINT "system_class_roster_eligibility_receipts_decision_check" CHECK ("decision" IN ('allow', 'deny'))
);

CREATE INDEX "system_class_roster_eligibility_receipts_class_id_created_at_idx"
  ON "system_class_roster_eligibility_receipts"("class_id", "created_at");
