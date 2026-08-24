# 生产发布流程对抗审查

审查日期：2026-08-24

待发布版本：`f88f3b2ecbdf96ea219f7189319a9f46bd6d292c`

CI：GitHub Actions run `32688829076` 成功。

决策：**NO-GO，未触发生产发布。** 代码 CI 通过不能覆盖密钥、SSH、DNS/证书、数据备份和真实模型问答门禁。

## 一、本次实时证据

| 检查 | 结果 |
| --- | --- |
| 指定 SHA 的 CI | 通过 |
| GitHub `production` 审批保护 | 缺失，`protection_rules=[]` |
| 国内 Actions SSH Secrets | 缺失 |
| 国内 SSH Variables | 缺失 |
| `PRODUCTION_BASE_URL` | 缺失 |
| `FOREIGN_AI_GATEWAY_URL` | 缺失 |
| 国外 SSH Secrets / Variables | 已登记 |
| 国内 `47.104.247.126:22` | 连接超时 |
| 国外 `50.6.224.46:22` | 网络可达，本机无 Actions 私钥 |
| `xiangyang.rippa.com` DNS | 仍指向国外主机 |
| `xiangyang.rippa.com` HTTPS | 证书不包含该域名，验证失败 |
| `ai-xiangyang.rippa.com` | 无可用 DNS/HTTPS |
| 国内 HTTP 健康 | `http://47.104.247.126:8080/api/health` 返回 200 |
| 最近生产发布运行 | 无 |

## 二、Standards 轴

### 硬违规

1. 原工作流在发布国外网关前未预检国内 SSH、生产 URL、DNS/证书及模型 Key，违反缺失生产参数即停止的规则。
2. `pg_restore --list` 只能证明 dump 归档可读，不能证明能在隔离数据库恢复。
3. 发布治理变更必须同步 `PROJECT_LOG.md` 与 `PROJECT_STATUS.md`。

### 判断项

- 国内与国外固定发布程序重复度高；安全修复需要同步两份。当前暂不抽象，避免在服务器尚未全部接入时扩大变更面。

## 三、Spec 轴

1. 手册要求 `production` 人工审批，但 Environment 当前没有保护规则。
2. 国内受限 SSH 接入尚未执行；工作流所需的国内 Secrets/Variables 和两个验收 URL 仍缺失。
3. 工作流分别检查网关健康和国内 RAG，但尚不能证明学生问答真正经由国外网关调用 DeepSeek。
4. 发布后教材验收失败时没有自动跨服务回滚，可能留下部分上线状态。
5. PostgreSQL 发布前 dump 已实现，但隔离恢复演练、`backend/uploads` 异机灾备和 staging 都未建立。

## 四、额外流程缺口

### P0

1. 项目红线仍记录模型 Key 无效；网关 `/health` 只报告进程和路由配置，不调用模型供应商。
2. 当前业务 Chat/Embedding/模型管理链路尚未全部迁往无状态网关，因此现有学生问答 PASS 也不能证明国外网关链路 PASS。
3. 国外网关旧的 PM2 重启逻辑可能继续运行旧脚本路径，而不是新 release。

### P1

1. 发布目录以 SHA 固定命名，失败后重试同一 SHA 不幂等，可遇到已存在文件或符号链接。
2. 没有磁盘剩余空间、Node/npm、PM2、PostgreSQL 客户端、`flock`、`tar` 和 `curl` 的服务器依赖预检。
3. 没有 release 与 backup 的保留/清理策略，长期运行可填满磁盘。
4. GitHub Actions 使用版本 tag 而非完整 commit SHA，供应链安全仍可改进。
5. 临时验收学生没有停用/删除流程，会持续污染生产用户数据。

## 五、必需参数和保证条件

| 类别 | 必需项 | 保存位置 | 当前状态 |
| --- | --- | --- | --- |
| GitHub 国内 SSH | `DOMESTIC_SSH_PRIVATE_KEY`、`DOMESTIC_SSH_KNOWN_HOSTS` | `production` Secrets | 缺失 |
| GitHub 国内定位 | `DOMESTIC_SSH_HOST/PORT/USER` | `production` Variables | 缺失 |
| GitHub 国外 SSH | `FOREIGN_SSH_PRIVATE_KEY`、`FOREIGN_SSH_KNOWN_HOSTS` | `production` Secrets | 已有 |
| GitHub 国外定位 | `FOREIGN_SSH_HOST/PORT/USER` | `production` Variables | 已有 |
| 公网验收 | `PRODUCTION_BASE_URL`、`FOREIGN_AI_GATEWAY_URL` | `production` Variables | 缺失 |
| 国内运行时 | `DATABASE_URL`、`JWT_SECRET`、`ENCRYPTION_KEY`、嵌入/OCR/Redis 参数 | 国内服务器 `.env` | 尚无法复核 |
| 国外运行时 | 网关密钥、有效供应商 Key、路由 alias、超时 | 国外服务器 `.env` | Key 有效性不通过 |
| DNS/HTTPS | 国内业务域名、国外 AI 子域名、匹配证书 | DNS/证书平台 | 缺失/错配 |
| 数据保护 | 可恢复 DB dump、uploads 异机备份、加密 `.env` 备份 | 国内异机/OSS | 部分完成 |
| staging | 独立 DB、脱敏数据、域名、SSH、独立网关限额 | GitHub `staging` + 国内隔离资源 | 缺失 |

## 六、本次已补的可控门禁

1. 新增“生产参数与发布通道预检”；两台服务器与 URL 未同时就绪时，国外网关也不会先行发布。
2. 独立 RAG 验收工作流不再接受任意 URL，只读受管的 `PRODUCTION_BASE_URL`。
3. 验收 URL 使用参数传递，不再拼接进 `bash -c`。
4. 国外网关切版时显式从新 release 重建 PM2 进程并重新加载受限 `.env`。
5. 国内应用产物备份移到数据库迁移之前，降低迁移后无应用回滚点的风险。

上述变更只会让流程更早、更安全地失败，不会自动填充缺失的基础设施参数。

## 七、本地回归证据

`CI=true bash scripts/pre-release-check.sh --ci` 已在非沙箱环境完整通过：

- 后端：244/244；
- 教材 RAG 质量与边界：9/9；
- 前端：10/10，并完成生产构建；
- OCR：8/8；
- AI 网关：健康、鉴权、alias 白名单、fallback、超时、流式输出与凭据替换协议全部通过。

这些证据只证明代码可构建且本地契约正常，不改变上述生产 `NO-GO` 决策。
