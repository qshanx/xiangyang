CREATE TABLE "mcp_oauth_clients" (
  "client_id" VARCHAR(200) NOT NULL,
  "redirect_uris" JSONB NOT NULL,
  "client_name" VARCHAR(200),
  "scope" VARCHAR(200),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "mcp_oauth_clients_pkey" PRIMARY KEY ("client_id")
);

CREATE TABLE "mcp_oauth_authorizations" (
  "id" UUID NOT NULL,
  "client_id" VARCHAR(200) NOT NULL,
  "user_id" INTEGER,
  "redirect_uri" VARCHAR(2000) NOT NULL,
  "resource" VARCHAR(1000) NOT NULL,
  "scopes" JSONB NOT NULL,
  "code_challenge" VARCHAR(200) NOT NULL,
  "state" VARCHAR(2000),
  "code_hash" CHAR(64),
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "approved_at" TIMESTAMP(3),
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mcp_oauth_authorizations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mcp_oauth_authorizations_code_hash_key" ON "mcp_oauth_authorizations"("code_hash");
CREATE INDEX "mcp_oauth_authorizations_client_id_expires_at_idx" ON "mcp_oauth_authorizations"("client_id", "expires_at");
CREATE INDEX "mcp_oauth_authorizations_status_expires_at_idx" ON "mcp_oauth_authorizations"("status", "expires_at");

CREATE TABLE "mcp_oauth_refresh_tokens" (
  "token_hash" CHAR(64) NOT NULL,
  "client_id" VARCHAR(200) NOT NULL,
  "user_id" INTEGER NOT NULL,
  "resource" VARCHAR(1000) NOT NULL,
  "scopes" JSONB NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mcp_oauth_refresh_tokens_pkey" PRIMARY KEY ("token_hash")
);

CREATE INDEX "mcp_oauth_refresh_tokens_user_id_expires_at_idx" ON "mcp_oauth_refresh_tokens"("user_id", "expires_at");
CREATE INDEX "mcp_oauth_refresh_tokens_client_id_expires_at_idx" ON "mcp_oauth_refresh_tokens"("client_id", "expires_at");
