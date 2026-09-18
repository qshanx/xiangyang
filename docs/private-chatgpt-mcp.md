# 向阳私有运营数据 MCP

这个 MCP 只给 ChatGPT 做运营、成本和稳定性分析。它不是生产数据库入口。

## 能读到什么

- 平台聚合概览。用户、学生、教师、项目和会话活动只返回总数。
- AI 调用聚合。Token、已记录成本、操作维度的成功率和延迟。

它不会返回学生和家长资料、会话正文、错题内容、上传文件、IP、原始请求日志、模型密钥、API 地址或任意 SQL 结果。

## 上线前配置

在生产后端 `.env` 中填入下面变量。

```dotenv
MCP_PUBLIC_ORIGIN=https://mcp.example.com
MCP_OAUTH_SIGNING_SECRET=使用独立随机字符串且至少32字符
MCP_ALLOWED_OPERATOR_IDS=42
MCP_MAX_TOOL_CALLS_PER_MINUTE=20
```

`MCP_ALLOWED_OPERATOR_IDS` 必须是已有的系统管理员用户 ID。未配置、密钥太短、白名单为空或生产环境未使用 HTTPS 时，MCP 会保持关闭并拒绝访问。

不要复用 `JWT_SECRET`。撤销全部已连接的 ChatGPT 客户端时，替换 `MCP_OAUTH_SIGNING_SECRET` 并重启服务。

## 反向代理

MCP 使用 Streamable HTTP 和 OAuth 2.1。公网 HTTPS 入口必须把以下路径代理到后端，并保留 `Authorization`、`Host`、`X-Forwarded-For` 与流式响应。

- `/mcp`
- `/authorize`
- `/token`
- `/register`
- `/revoke`
- `/mcp-login`
- `/.well-known/oauth-authorization-server`
- `/.well-known/oauth-protected-resource/mcp`

不要为这些路径配置静态 Basic Auth，也不要缓存 `/authorize`、`/token` 或 `/mcp-login`。

## 连接和验证

在 ChatGPT 开发者模式添加 `https://mcp.example.com/mcp`。首次调用工具时，ChatGPT 会通过 OAuth 授权码加 PKCE 流程跳转到向阳的管理员登录页。只有同时满足以下条件才会签发令牌。

1. 登录的是启用状态的系统管理员。
2. 管理员 ID 位于 `MCP_ALLOWED_OPERATOR_IDS`。
3. ChatGPT 请求的权限仅为 `business_metrics:read`，且资源地址精确匹配该 MCP。

每次工具调用都会在 `audit_logs` 写入 `mcp_business_data` 记录，包含管理员 ID、ChatGPT OAuth 客户端 ID、MCP 请求 ID 和经过限制的工具参数。审计写入失败时查询直接失败。

先在非生产环境用 MCP Inspector 验证初始化、无令牌访问、无效权限、白名单外账号、两项工具的正常与非法参数。生产发布后再在 ChatGPT 中验证一次授权与两项工具调用。
