# 向阳 AI 网关 Module

## Interface

国内业务只知道一个受限网关地址和三个稳定能力入口：

| 能力 | 调用路径 | 可见别名 |
| --- | --- | --- |
| AI 教练对话 | `POST /v1/chat/completions` | `coach-main` |
| 教材检索嵌入 | `POST /v1/embeddings` | `textbook-embedding` |
| 英文朗读 | `POST /v1/audio/speech` | `student-en-gb` |

调用方不传递供应商 Key、真实模型、端点或音色。教学策略、提示词、教材上下文与学生会话仍属于国内业务后端，不属于这个 Module。

## Implementation

网关内部按能力选择 Adapter：

```text
AI coach backend
  -> Xiangyang AI Gateway
       -> LiteLLM Adapter: coach-main
       -> DashScope embedding Adapter: textbook-embedding
       -> DashScope Qwen TTS Adapter: student-en-gb
```

LiteLLM 在本期只承担已验证的标准聊天模型管理：模型别名、供应商 Key 与路由。百炼 TTS 与当前教材嵌入仍保留原生 Adapter，因为它们的请求和响应字段不能安全假设为 OpenAI 通用协议；预算和观测会在后续接入其持久化配置后再启用。

## 启用顺序

1. 默认 `AI_GATEWAY_CHAT_BACKEND=direct`，保留当前生产行为。
2. 在国外网关受限文件 `/opt/xiangyang-ai-gateway/shared/.env` 中补充：

   ```dotenv
   AI_GATEWAY_CHAT_BACKEND=litellm
   LITELLM_SERVICE_KEY=<随机独立服务密钥>
   LITELLM_GATEWAY_URL=http://litellm:4000
   AI_GATEWAY_LITELLM_CHAT_ALIASES=["coach-main"]
   AI_GATEWAY_DEFAULT_MODEL_ALIAS=coach-main
   ```

   `DEEPSEEK_API_KEY` 继续只存在该受限文件中，LiteLLM 使用它访问 `coach-main`。国内服务无须获得 LiteLLM 或供应商密钥。

3. 国内服务把已有 `AI_GATEWAY_MODEL_ALIASES` 映射到 `coach-main`，逐项打开已存在的 AI 教练网关开关。
4. 发布门禁必须验证：健康页能力列表、真实聊天 SSE、原生嵌入向量维度、真实英文音频。任一失败则保留 `direct` 或回滚发布。

## 验收边界

- LiteLLM 容器只有 `AI_GATEWAY_CHAT_BACKEND=litellm` 时才随发布启动；因此合并此改动本身不改变线上流量。
- `DASHSCOPE_TTS_API_KEY` 仍是英文朗读的唯一人工申请项；没有真实 Key 时不得把朗读标为可用。
- 若未来智谱 TTS 是标准 `/audio/speech`，可接入 LiteLLM；若是原生协议，新增 Adapter 并维持 `student-en-gb` Interface 不变。
