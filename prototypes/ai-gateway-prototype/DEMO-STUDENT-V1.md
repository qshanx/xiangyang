# 19:00 学生 AI 问答演示（本地、无状态）

此目录的演示路径只用于本机 19:00 演示：默认由现有 Gateway 调用本机 Ollama `gemma4:latest`，不读取 provider key、不访问数据库、不写入业务数据；脚本不会修改任何 `.env`。不要把这条路径作为生产配置或发布资产。

先验证 Gateway 到固定本地 stub 的 SSE 协议（仅协议验证，不是默认演示上游）：

```bash
cd /private/tmp/xiangyang-demo-student-ai-1900/prototypes/ai-gateway-prototype
node scripts/verify-student-v1-demo.mjs
```

确认 Ollama 已运行并有 `gemma4:latest` 后，验证真实本地模型的 Gateway SSE：

```bash
cd /private/tmp/xiangyang-demo-student-ai-1900/prototypes/ai-gateway-prototype
node scripts/verify-student-v1-ollama.mjs
```

启动真实本地模型的演示 Gateway（保持该终端运行）：

```bash
cd /private/tmp/xiangyang-demo-student-ai-1900/prototypes/ai-gateway-prototype
bash scripts/run-student-v1-demo-gateway.sh
```

脚本把 `demo-student-v1` 路由到 `http://127.0.0.1:11434/v1/chat/completions` 的 `gemma4:latest`；它仅传入固定的本地 dummy token `ollama-local-demo-token`，Ollama 忽略该 token，未使用任何 provider key。

另一个终端启动已准备好演示数据库、学生账号和依赖的业务后端时，**仅在该进程环境**加入以下变量；不要写回 `backend/.env`：

```bash
export STUDENT_V1_SSE_AI_GATEWAY_ENABLED=true
export FOREIGN_AI_GATEWAY_URL=http://127.0.0.1:3107
export AI_GATEWAY_SECRET=demo-student-v1-gateway-secret
export AI_GATEWAY_MODEL_ALIASES='{"ollama:gemma4:latest":"demo-student-v1"}'
cd /private/tmp/xiangyang-demo-student-ai-1900/backend && npm run start:dev
```

三角色 seed 会创建可供学生选择的 `ollama:gemma4:latest` 默认模型，因此上述别名应保持不变；右侧始终是 `demo-student-v1`。业务后端的 `ENCRYPTION_KEY` 必须与 seed 时使用的值相同，才能读取该模型的已加密配置。

前端仍按常规方式启动并访问 `/student/ai-teacher`。当 V1 SSE 路径可用时，页面会收到 Gemma 的中文分片；若 SSE 请求失败，现有页面仍会走既有非流式回退，但该回退不使用此 SSE Gateway 开关。
