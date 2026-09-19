# 英文朗读：生产故障复盘与接口设计

## 结论

学生端按钮和受权的朗读路由均已连通；生产点击失败发生在网关之后。原实现只有一个泛 OpenAI 兼容转发，并把 Kokoro 的 `bf_emma` 音色从学生业务层一路传到下游。生产网关没有对应的 TTS 路由和提供商凭据，因此返回 500。

本次选择百炼 `qwen3-tts-flash`。它支持 HTTP 调用与英文合成；请求使用 Qwen-TTS 原生端点，而不是 OpenAI 兼容协议。音色 `Cherry` 只作为待真实探针确认的初始候选，不能在未配置 Key 时宣称已经可用。

## 深模块、浅接口审阅

| Module | 对调用方的 Interface | 隐藏在 Implementation 中 |
| --- | --- | --- |
| 学生朗读 | `synthesize({ text, locale: 'en-GB' })` | 内容归属校验、英文块提取、缓存 |
| 国内网关 Adapter | 配置一个业务 alias 后发送文本 | 网关鉴权、超时、稳定错误转换 |
| 国外语音网关 | `POST /v1/audio/speech`，仅接受业务 alias、英文文本、locale | 路由白名单、提供商模型、音色、百炼原生协议、音频下载 |

这样形成一个真实的 **Seam**：学生代码不知道供应商、模型名、音色、端点和 Key；两种内部 **Adapter**（既有 OpenAI 兼容 TTS 与 DashScope Qwen TTS）可以在网关内替换。接口变小带来更高 **Depth**、调用方 **Leverage** 和故障定位 **Locality**。

## 配置与发布顺序

1. 在百炼北京地域创建一个只用于朗读的 API Key，写入国外网关的受限 `/opt/xiangyang-ai-gateway/shared/.env` 的 `DASHSCOPE_TTS_API_KEY`，绝不写进 Git、浏览器或聊天。
2. 不填写其他 TTS 参数：网关自动提供 `student-en-gb`，并封装 `qwen3-tts-flash`、默认音色和 DashScope 原生端点；可选覆盖仅用于以后获提供商批准的调整。
3. 先发布国外网关；服务器内探针必须拿到非空 `audio/*` 响应。
4. 再发布国内服务。国内发布门禁会临时注册学生、生成包含英文的回复、读取朗读块并请求实际音频。

失败时，网关发布会在切换后回滚；国内发布会因为真实验收失败而不能宣布成功。密钥不经过 GitHub Actions 日志。

## 官方依据

- [获取与配置 API Key](https://help.aliyun.com/zh/model-studio/get-api-key)
- [语音合成模型概览](https://help.aliyun.com/zh/model-studio/tts-model)
- [非实时语音合成调用指南](https://help.aliyun.com/zh/model-studio/non-realtime-tts-user-guide)
