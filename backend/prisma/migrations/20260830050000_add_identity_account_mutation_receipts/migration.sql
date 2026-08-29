CREATE TABLE "identity_account_mutation_receipts" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "idempotency_key" VARCHAR(100) NOT NULL,
    "command_type" VARCHAR(50) NOT NULL,
    "fingerprint" CHAR(64) NOT NULL,
    "disposition" VARCHAR(20) NOT NULL,
    "result_state_version" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "identity_account_mutation_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "identity_account_mutation_receipts_user_id_idempotency_key_key"
ON "identity_account_mutation_receipts"("user_id", "idempotency_key");

CREATE INDEX "identity_account_mutation_receipts_expires_at_idx"
ON "identity_account_mutation_receipts"("expires_at");

ALTER TABLE "identity_account_mutation_receipts"
ADD CONSTRAINT "identity_account_mutation_receipts_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
