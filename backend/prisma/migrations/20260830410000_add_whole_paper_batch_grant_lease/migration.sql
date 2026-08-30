-- #111: a batch item grant is a short, durable lease claimed before Multer.
ALTER TABLE "paper_assessment_batch_items"
  ADD COLUMN "grant_lease_expires_at" TIMESTAMP(3);

ALTER TABLE "paper_assessment_batch_items"
  ADD CONSTRAINT "paper_assessment_batch_items_grant_lease_ck" CHECK (
    ("orchestration_phase" <> 'grant_issued') OR
    ("active_grant_ref" IS NOT NULL AND "grant_lease_expires_at" IS NOT NULL)
  );
