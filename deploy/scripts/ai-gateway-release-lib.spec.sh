#!/usr/bin/env bash

set -Eeuo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
test_root="$(mktemp -d)"
trap 'rm -rf "$test_root"' EXIT

release_dir="$test_root/releases/new-release"
previous_release="$test_root/releases/old-release"
DEPLOY_PATH="$test_root/deploy"
shared_env="$DEPLOY_PATH/shared/.env"
APP_PORT=3107
COMPOSE_PROJECT_NAME=xiangyang-ai-gateway-test
switched=0
calls="$test_root/calls"

make_release() {
  local release="$1"
  local backend="$2"
  install -d "$release/deploy/templates" "$release/deploy/scripts"
  printf 'AI_GATEWAY_CHAT_BACKEND=%s\n' "$backend" > "$release/runtime.env"
  cp "$PROJECT_DIR/deploy/templates/ai-gateway-docker-compose.yml" "$release/deploy/templates/ai-gateway-docker-compose.yml"
  cp "$PROJECT_DIR/deploy/scripts/read-ai-gateway-env.mjs" "$release/deploy/scripts/read-ai-gateway-env.mjs"
  cp "$PROJECT_DIR/deploy/scripts/verify-ai-gateway-model.sh" "$release/deploy/scripts/verify-ai-gateway-model.sh"
  cp "$PROJECT_DIR/deploy/scripts/speech-probe-failure.mjs" "$release/deploy/scripts/speech-probe-failure.mjs"
}

make_release "$release_dir" direct
make_release "$previous_release" direct
install -d "$DEPLOY_PATH/shared"
printf '%s\n' 'GATEWAY_SECRET=test-secret' 'AI_GATEWAY_CHAT_BACKEND="LiteLLM"' 'LITELLM_SERVICE_KEY=test-service-key' > "$shared_env"

docker() {
  printf 'docker %s|%s\n' "$AI_GATEWAY_RELEASE_DIR" "$*" >> "$calls"
}

mv() {
  if [[ "$1" == '-Tf' ]]; then
    command rm -f "$3"
    command mv -f "$2" "$3"
    return
  fi
  command mv "$@"
}

curl() {
  printf 'health %s\n' "$*" >> "$calls"
}

bash() {
  printf 'model-probe %s\n' "$*" >> "$calls"
}

source "$PROJECT_DIR/deploy/scripts/ai-gateway-release-lib.sh"

start_gateway "$previous_release"
verify_gateway "$previous_release"
grep -F "docker $previous_release|compose" "$calls" >/dev/null
! grep -F -- '--profile litellm' "$calls" >/dev/null
! grep -F -- '--retry-all-errors' "$calls" >/dev/null
grep -F "model-probe $previous_release/deploy/scripts/verify-ai-gateway-model.sh --env-file $shared_env --runtime-env $previous_release/runtime.env --port $APP_PORT" "$calls" >/dev/null

ln -s "$release_dir" "$DEPLOY_PATH/current"
switched=1
set +e
(
  false
  rollback
)
rollback_status=$?
set -e
[[ "$rollback_status" -eq 1 ]]
[[ "$(readlink "$DEPLOY_PATH/current")" == "$previous_release" ]]
grep -F "docker $previous_release|compose" "$calls" >/dev/null
grep -F "model-probe $previous_release/deploy/scripts/verify-ai-gateway-model.sh" "$calls" >/dev/null

legacy_release="$test_root/releases/legacy-release"
install -d "$legacy_release"
prepare_legacy_rollback_manifest "$legacy_release"
[[ -f "$legacy_release/runtime.env" ]]
[[ -f "$legacy_release/deploy/templates/ai-gateway-docker-compose.yml" ]]

# Startup connection resets must be retried even on older curl. A persistent
# failure must stop before invoking a model probe, including during rollback.
curl_attempts=0
sleep() { :; }
curl() {
  curl_attempts=$((curl_attempts + 1))
  (( curl_attempts >= 3 ))
}
verify_gateway "$previous_release"
[[ "$curl_attempts" -eq 3 ]]

: > "$calls"
curl_attempts=0
curl() {
  curl_attempts=$((curl_attempts + 1))
  return 56
}
if verify_gateway "$previous_release"; then
  echo 'unhealthy gateway must fail verification' >&2
  exit 1
fi
[[ "$curl_attempts" -eq 6 ]]
! grep -F 'model-probe' "$calls" >/dev/null

echo 'ai-gateway release rollback contract passed'
