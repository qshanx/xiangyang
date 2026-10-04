#!/usr/bin/env bash
# 兼容入口：只读检查独立本地 staging，端口和数据库配置由部署钩子维护。
set -euo pipefail
exec bash "$(dirname "$0")/local-staging.sh" status
