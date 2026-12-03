#!/usr/bin/env bash
# Shared by config-only and full checks.
set -euo pipefail
cd "$(dirname "$0")/.."
# The configuration tests create their own repositories and signing fixtures.
unset LOCAL_CI_RELEASE_BASE LOCAL_CI_RELEASE_RECHECK
unset LOCAL_CI_RUNNER_ID LOCAL_CI_SIGNER_ID LOCAL_CI_SIGNING_KEY_FILE LOCAL_CI_TRUSTED_SIGNERS_FILE LOCAL_CI_PROOF_TTL_SECONDS
if [[ "${1:-}" == --postgres ]]; then
  node --test scripts/test/textbook-upload.postgres.spec.mjs
  exit 0
fi
if [[ "${1:-}" == --archive ]]; then
  node --test deploy/scripts/frontend-build-context.spec.mjs frontend/test/frontend-only-release.spec.mjs
  exit 0
fi
node --test deploy/scripts/configure-domestic-coach-agent.spec.mjs
node --test scripts/test/issue-closure-gate.spec.mjs scripts/test/issue-map-gate.spec.mjs
node --test scripts/local-ci-contract.test.mjs scripts/test/local-ci-*.spec.mjs scripts/test/local-staging.spec.mjs scripts/test/local-staging-snapshot.spec.mjs
node --test tests/e2e/evals/*.test.mjs tests/e2e/helpers/*.test.mjs
node --test scripts/test/core-learning-runner.spec.mjs scripts/test/local-staging-provenance.spec.mjs
node --test scripts/test/pr-agent-review*.spec.mjs scripts/test/pr-review-hook.spec.mjs scripts/test/local-staging-lease.spec.mjs scripts/test/product-usage-review.spec.mjs scripts/wrongbook-eval/teaching-replay*.test.mjs
node --test scripts/test/textbook-deployment-verify.spec.mjs scripts/test/textbook-upload.spec.mjs scripts/test/import-verified-textbook-from-source-bundle.spec.mjs
node --test deploy/scripts/ocr-release.spec.mjs
node --test deploy/scripts/rag-release-maintenance.spec.cjs
node --test deploy/scripts/read-ai-gateway-env.spec.mjs deploy/scripts/gateway-build-context.spec.mjs
node --test deploy/scripts/speech-probe-failure.spec.mjs
node --test deploy/scripts/ensure-domestic-ai-gateway-env.spec.mjs deploy/scripts/configure-domestic-voice.spec.mjs
bash deploy/scripts/ai-gateway-release-lib.spec.sh
bash -c 'cd backend && node --test --require ts-node/register test/production-ci-gate.spec.ts test/release-retention.spec.ts'
node -e 'const fs=require("fs"),path=require("path"),yaml=require("./backend/node_modules/js-yaml");function walk(p){for(const d of fs.readdirSync(p,{withFileTypes:true})){const f=path.join(p,d.name);if(d.isDirectory())walk(f);else if(/\.ya?ml$/.test(f))yaml.load(fs.readFileSync(f,"utf8"));}}walk(".github");'
bash -c 'for f in scripts/local-release.sh deploy/server-bootstrap/domestic-release.sh deploy/scripts/send-domestic-artifact.sh scripts/local-ci.sh scripts/local-ci-config.sh scripts/local-ci-env.sh scripts/health-check.sh scripts/local-staging.sh scripts/setup-local-ci.sh scripts/publish-local-ci.sh scripts/verified-pr.sh scripts/require-successful-ci.sh scripts/publish-ci-terminal.sh scripts/read-ci-terminal.sh scripts/audit-release-protection.sh deploy/scripts/deploy-ai-gateway.sh deploy/scripts/deploy-ai-gateway-release.sh deploy/scripts/ai-gateway-release-lib.sh deploy/scripts/verify-ai-gateway-model.sh deploy/scripts/deploy-domestic-ai-gateway.sh deploy/scripts/deploy-domestic.sh deploy/scripts/deploy-domestic-frontend.sh deploy/scripts/deploy-target.sh .githooks/pre-push .githooks/pre-commit; do bash -n "$f" || exit; done'
