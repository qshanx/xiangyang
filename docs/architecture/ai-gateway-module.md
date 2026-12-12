# 向阳 AI 网关 Module

## Interface

国内业务服务只使用一个中性 Interface：`AI_GATEWAY_URL`、`AI_GATEWAY_SECRET`，以及
稳定模型别名（例如 `coach-main`、`student-en-gb`）。它不感知供应商 URL、供应商
凭据或网关所在地域；旧 `FOREIGN_AI_GATEWAY_URL` 仅在迁移期间作为回退。

## Region ownership

- 国内网关部署在国内业务机的本机回环地址。它的受限共享环境文件只需要
  `DASHSCOPE_API_KEY`：该 Key 同时供 Qwen 聊天与英文朗读使用。发布时自动生成
  网关访问密钥，并把访问密钥（而非供应商 Key）写入业务服务环境。
- 德国网关只保留给需要海外供应商访问的模型。两侧拥有独立发布目录、运行环境、
  健康检查与回滚状态，不能互相读取密钥。
- 首次国内发布仍经现有的受限 `domestic` 发布入口完成，原因是该入口是当前唯一
  被授权操作国内服务的服务器入口；它会先验证国内网关，再切换业务服务。

国内业务只知道一个受限网关地址和三个稳定能力入口：

| 能力 | 调用路径 | 可见别名 |
| --- | --- | --- |
| AI 教练对话 | `POST /v1/chat/completions` | `coach-main` |
| 教材检索嵌入 | `POST /v1/embeddings` | `textbook-embedding` |
| 英文朗读 | `POST /v1/audio/speech` | `student-en-gb` |

调用方不传递供应商 Key、真实模型、端点或音色。教学策略、提示词、教材上下文与学生会话仍属于国内业务后端，不属于这个 Module。

对普通教练的文本流，聊天响应头 `X-AI-Route-Result` 标记本次网关选中主路由（`primary`）、回退（`fallback`）或代理内部无法确认（`unknown`）。旧网关未提供此可选响应头时，后端同样标记 `unknown`。真实型号从上游 SSE 的 `model` 字段读取，只有流正常完成且型号一致时才作为管理员核验材料。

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
2. 德国网关的非密钥运行配置在版本控制的 `ai-gateway/runtime.env` 修改，提交后通过既有发布入口发布该 SHA：

   ```dotenv
   AI_GATEWAY_CHAT_BACKEND=litellm
   LITELLM_GATEWAY_URL=http://litellm:4000
   AI_GATEWAY_LITELLM_CHAT_ALIASES=["coach-main"]
   AI_GATEWAY_DEFAULT_MODEL_ALIAS=coach-main
   ```

   `deploy-ai-gateway.sh` 经 `deploy-ai-gateway-release.sh` 归档该版本清单；`start_gateway` 从发布目录的 `runtime.env` 决定 LiteLLM profile。Compose 依次加载共享密钥文件和版本清单，后者覆盖同名值。因此仅修改 shared/.env 中的 backend 或别名不能启用 LiteLLM。别名、路由、端点、超时和 Compose 模板随版本回滚，不把密钥写入运行清单。

   `LITELLM_SERVICE_KEY`、`DEEPSEEK_API_KEY` 等密钥只保存在德国网关受限文件 `/opt/xiangyang-ai-gateway/shared/.env`；国内服务无须获得它们。国内网关继续使用独立的 `runtime.domestic.env`，本步骤不改变其聊天模式或密钥。

   升级前，旧发布必须已保存当时的 `runtime.env`、Compose 模板和探针脚本。历史版本缺少清单时发布在切换 `current` 前失败；先从该历史版本源码及当时实际生效配置核对、恢复清单，不能复制新版本配置冒充旧配置。已存在的历史清单不被改写。

3. 国内服务把已有 `AI_GATEWAY_MODEL_ALIASES` 映射到 `coach-main`，逐项打开已存在的 AI 教练网关开关。
4. 发布门禁必须验证：健康页能力列表、真实聊天 SSE、原生嵌入向量维度、真实英文音频。任一失败则保留 `direct` 或回滚发布。

## 验收边界

- LiteLLM 容器只有 `AI_GATEWAY_CHAT_BACKEND=litellm` 时才随发布启动；因此合并此改动本身不改变线上流量。
- `DASHSCOPE_TTS_API_KEY` 仍是英文朗读的唯一人工申请项；没有真实 Key 时不得把朗读标为可用。
- 若未来智谱 TTS 是标准 `/audio/speech`，可接入 LiteLLM；若是原生协议，新增 Adapter 并维持 `student-en-gb` Interface 不变。
