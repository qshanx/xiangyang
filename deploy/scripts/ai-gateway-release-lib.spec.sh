#!/usr/bin/env bash

set -Eeuo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
test_root="$(mktemp -d)"
test_root="$(cd "$test_root" && pwd -P)"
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
  local resolved
  resolved=$(cd "$AI_GATEWAY_RELEASE_DIR" && pwd -P)
  [[ "$AI_GATEWAY_RUNTIME_ENV" == "$AI_GATEWAY_RELEASE_DIR/runtime.env" ]]
  [[ "$*" == *"--file $AI_GATEWAY_RELEASE_DIR/deploy/templates/ai-gateway-docker-compose.yml"* ]]
  printf 'docker %s|%s|runtime=%s|template=%s\n' "$resolved" "$*" \
    "$(cat "$AI_GATEWAY_RUNTIME_ENV")" "$(cksum < "$AI_GATEWAY_RELEASE_DIR/deploy/templates/ai-gateway-docker-compose.yml")" >> "$calls"
  printf 'base-image %s|%s\n' "$resolved" "$AI_GATEWAY_NODE_BASE_IMAGE" >> "$calls"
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
  local resolved
  resolved=$(cd "$(dirname "$1")/../.." && pwd -P)
  printf 'model-probe %s|%s|runtime=%s\n' "$resolved" "$*" "$(cat "$resolved/runtime.env")" >> "$calls"
  return "${probe_status:-0}"
}

source "$PROJECT_DIR/deploy/scripts/ai-gateway-release-lib.sh"

# Ambient settings must not change a legacy/German release's default.
export AI_GATEWAY_NODE_BASE_IMAGE=unexpected-ambient-image
start_gateway "$previous_release"
grep -Fx "base-image $previous_release|node:22-alpine" "$calls" >/dev/null
verify_gateway "$previous_release"
grep -F "docker $previous_release|compose" "$calls" >/dev/null
if grep -F -- '--profile litellm' "$calls" >/dev/null; then exit 1; fi
if grep -F -- '--retry-all-errors' "$calls" >/dev/null; then exit 1; fi
grep -F "model-probe $previous_release|$previous_release/deploy/scripts/verify-ai-gateway-model.sh --env-file $shared_env --runtime-env $previous_release/runtime.env --port $APP_PORT" "$calls" >/dev/null

# The actual release entry point uses start_gateway: only the versioned manifest
# selects the profile, even when shared environment values disagree.
: > "$calls"
domestic_image="$(read_env_value "$PROJECT_DIR" "$PROJECT_DIR/prototypes/ai-gateway-prototype/runtime.domestic.env" AI_GATEWAY_NODE_BASE_IMAGE)"
[[ "$domestic_image" == public.ecr.aws/docker/library/node@sha256:* ]]
printf 'AI_GATEWAY_NODE_BASE_IMAGE=%s\n' "$domestic_image" >> "$release_dir/runtime.env"
start_gateway "$release_dir"
grep -Fx "base-image $release_dir|$domestic_image" "$calls" >/dev/null
printf 'AI_GATEWAY_CHAT_BACKEND="LiteLLM"\n' > "$release_dir/runtime.env"
printf 'AI_GATEWAY_NODE_BASE_IMAGE=%s\n' "$domestic_image" >> "$release_dir/runtime.env"
printf '%s\n' 'AI_GATEWAY_CHAT_BACKEND=direct' 'LITELLM_SERVICE_KEY=test-service-key' > "$shared_env"
start_gateway "$release_dir"
grep -F -- '--profile litellm' "$calls" >/dev/null
grep -Fx "base-image $release_dir|$domestic_image" "$calls" >/dev/null
# Make template identity visibly different so rollback cannot reuse the new one.
printf '\n# previous release template\n' >> "$previous_release/deploy/templates/ai-gateway-docker-compose.yml"
: > "$calls"

ln -s "$release_dir" "$DEPLOY_PATH/current"
switched=1
set +e
(
  false
  rollback
)
rollback_status=$?
set -e
[[ "$rollback_status" -eq 1 ]] || exit 1
[[ "$(readlink "$DEPLOY_PATH/current")" == "$previous_release" ]] || exit 1
grep -F "docker $previous_release|compose" "$calls" >/dev/null
grep -Fx "base-image $previous_release|node:22-alpine" "$calls" >/dev/null
grep -F "model-probe $previous_release|" "$calls" >/dev/null
grep -F 'runtime=AI_GATEWAY_CHAT_BACKEND=direct' "$calls" >/dev/null
grep -F "template=$(cksum < "$previous_release/deploy/templates/ai-gateway-docker-compose.yml")" "$calls" >/dev/null
if grep -F -- '--profile litellm' "$calls" >/dev/null; then exit 1; fi
[[ "$(grep -c '^docker ' "$calls")" -eq 1 ]] || exit 1
[[ "$(grep -c '^model-probe ' "$calls")" -eq 1 ]] || exit 1

# Failure of the rollback model probe must be distinguished from successful recovery.
: > "$calls"
probe_status=23
set +e
( false; rollback )
rollback_status=$?
set -e
[[ "$rollback_status" -eq 70 ]] || exit 1
grep -F "model-probe $previous_release|" "$calls" >/dev/null
probe_status=0

legacy_release="$test_root/releases/legacy-release"
install -d "$legacy_release"
if prepare_legacy_rollback_manifest "$legacy_release"; then
  echo 'missing legacy configuration must fail before release switching' >&2
  exit 1
fi
[[ ! -e "$legacy_release/runtime.env" ]] || exit 1
[[ ! -e "$legacy_release/deploy" ]] || exit 1
[[ "$(readlink "$DEPLOY_PATH/current")" == "$previous_release" ]] || exit 1
legacy_manifest=$(cat "$previous_release/runtime.env")
prepare_legacy_rollback_manifest "$previous_release"
[[ "$(cat "$previous_release/runtime.env")" == "$legacy_manifest" ]] || exit 1

# Startup connection resets must be retried even on older curl. A persistent
# failure must stop before invoking a model probe, including during rollback.
curl_attempts=0
sleep() { :; }
curl() {
  curl_attempts=$((curl_attempts + 1))
  (( curl_attempts >= 3 ))
}
verify_gateway "$previous_release"
[[ "$curl_attempts" -eq 3 ]] || exit 1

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
[[ "$curl_attempts" -eq 6 ]] || exit 1
if grep -F 'model-probe' "$calls" >/dev/null; then exit 1; fi

echo 'ai-gateway release rollback contract passed'
