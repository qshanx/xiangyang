#!/usr/bin/env bash

read_env_value() {
  local cwd="$1"
  local env_file="$2"
  local name="$3"
  node "$cwd/deploy/scripts/read-ai-gateway-env.mjs" --file "$env_file" --value "$name"
}

read_chat_backend() {
  local cwd="$1"
  local runtime_env="$2"
  node "$cwd/deploy/scripts/read-ai-gateway-env.mjs" --file "$runtime_env" --chat-backend
}

prepare_legacy_rollback_manifest() {
  local legacy_release="$1"
  # A new release cannot reconstruct an older release's effective configuration.
  # Refuse before switching current rather than inventing a rollback manifest.
  local required
  for required in runtime.env deploy/templates/ai-gateway-docker-compose.yml \
    deploy/scripts/read-ai-gateway-env.mjs deploy/scripts/verify-ai-gateway-model.sh; do
    if [[ ! -r "$legacy_release/$required" ]]; then
      echo "旧网关发布缺少可核对的回滚清单: ${legacy_release}/${required}；请先从该旧版本及实际配置恢复清单" >&2
      return 1
    fi
  done
}

start_gateway() {
  local cwd="$1"
  local release_sha
  local compose_file="$cwd/deploy/templates/ai-gateway-docker-compose.yml"
  local runtime_env="$cwd/runtime.env"
  local chat_backend
  local node_base_image
  release_sha="$(basename "$cwd")"
  [[ -r "$compose_file" && -r "$runtime_env" ]] || {
    echo "发布版本缺少不可变的网关运行清单: $cwd" >&2
    return 1
  }
  chat_backend="$(read_chat_backend "$cwd" "$runtime_env")"
  # Resolve per release, including rollback: never inherit a new release's
  # image override from the shell or from the shared secrets file.
  node_base_image="$(read_env_value "$cwd" "$runtime_env" AI_GATEWAY_NODE_BASE_IMAGE)"
  node_base_image="${node_base_image:-node:22-alpine}"
  if [[ "$chat_backend" == "litellm" ]]; then
    [[ -n "$(read_env_value "$cwd" "$shared_env" LITELLM_SERVICE_KEY)" ]] || {
      echo "AI_GATEWAY_CHAT_BACKEND=litellm 时必须配置 LITELLM_SERVICE_KEY" >&2
      return 1
    }
    AI_GATEWAY_RELEASE_DIR="$cwd" \
    AI_GATEWAY_SHARED_ENV="$shared_env" \
    AI_GATEWAY_RUNTIME_ENV="$runtime_env" \
    AI_GATEWAY_IMAGE_TAG="$release_sha" \
    AI_GATEWAY_PORT="$APP_PORT" \
    AI_GATEWAY_NODE_BASE_IMAGE="$node_base_image" \
      docker compose \
        --profile litellm \
        --project-name "$COMPOSE_PROJECT_NAME" \
        --file "$compose_file" \
        up --detach --build --remove-orphans
    return
  fi
  AI_GATEWAY_RELEASE_DIR="$cwd" \
  AI_GATEWAY_SHARED_ENV="$shared_env" \
  AI_GATEWAY_RUNTIME_ENV="$runtime_env" \
  AI_GATEWAY_IMAGE_TAG="$release_sha" \
  AI_GATEWAY_PORT="$APP_PORT" \
  AI_GATEWAY_NODE_BASE_IMAGE="$node_base_image" \
    docker compose \
      --project-name "$COMPOSE_PROJECT_NAME" \
      --file "$compose_file" \
      up --detach --build --remove-orphans
}

verify_gateway() {
  local cwd="$1"
  local attempt
  local healthy=false
  # Older curl does not retry connection resets with --retry alone. A newly
  # started container can reset connections before Node begins listening.
  for attempt in {1..6}; do
    if curl --fail --silent --show-error --connect-timeout 5 --max-time 10 \
      "http://127.0.0.1:$APP_PORT/health" >/dev/null; then
      healthy=true
      break
    fi
    if (( attempt < 6 )); then sleep 2; fi
  done
  if [[ "$healthy" != true ]]; then
    echo "AI 网关启动健康检查失败" >&2
    return 1
  fi
  bash "$cwd/deploy/scripts/verify-ai-gateway-model.sh" \
    --env-file "$shared_env" \
    --runtime-env "$cwd/runtime.env" \
    --port "$APP_PORT"
}

rollback() {
  local exit_code=$?
  trap - ERR
  if (( switched == 1 )) && [[ -n "$previous_release" ]]; then
    echo "AI 网关发布失败，回滚到: $previous_release" >&2
    ln -sfn "$previous_release" "$DEPLOY_PATH/current.next"
    mv -Tf "$DEPLOY_PATH/current.next" "$DEPLOY_PATH/current"
    if ! start_gateway "$DEPLOY_PATH/current" || ! verify_gateway "$DEPLOY_PATH/current"; then
      echo "AI 网关回滚后的可用性探针失败，服务需要人工介入" >&2
      exit 70
    fi
  fi
  exit "$exit_code"
}
