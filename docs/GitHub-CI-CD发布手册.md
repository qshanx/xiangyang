# GitHub CI/CD 发布手册

## 结论

正式链路是：

```text
开发分支 -> Pull Request -> CI 门禁 -> main
-> production 人工审批 -> 国外 AI 网关
-> 国内业务服务（先备份数据库）
-> 真实学生教材问答与原文溯源验收
```

国内服务器保留网页、业务 API、数据库、教材和学生数据；国外服务器只保留 AI 网关和模型密钥，不连接业务数据库。

## Git 边界

私有仓库包含源码、Prisma 迁移、测试、CI/CD 和运维文档。以下内容禁止上传：

- 服务器 `.env`、API Key、SSH 私钥、数据库密码；
- 教材 PDF、用户上传文件、学生数据；
- PostgreSQL dump、运行日志、云解析报告和交付压缩包。

`scripts/repository-safety-check.sh` 会在 CI 中拦截超大文件、私钥和真实 `.env`。

GitHub CI 不上传教材原文、MinerU 派生文本或历史对话证据，因此只执行不依赖这些数据的代码回归。数据依赖的金标、教材问答和原文溯源用例，必须在部署后直接对生产数据执行，并保存脱敏验收证据。

## GitHub 一次性配置

1. 创建私有仓库，默认分支设为 `main`。
2. 为 `main` 开启 Pull Request 和 CI 必须通过的分支保护。
3. 创建 `production` Environment，配置必须审批人。
4. 在国内、国外服务器各生成一个只读 SSH key，将公钥添加为仓库 Deploy key，不允许写入。
5. 将 GitHub 发布公钥加入两台服务器 `authorized_keys`，私钥只保存为 GitHub Environment secrets。

> 当前账号的 GitHub Free 私有仓库不允许启用 `main` 分支保护。在升级 GitHub Pro 前，CI 和手工发布流程可运行，但 GitHub 不能强制阻止管理员绕过门禁直接推送。这是平台套餐限制，不得将当前状态标记为“已强制审批”。

生产发布仍会二次查询 GitHub Actions：只有所选 40 位 SHA 存在成功的 `CI` 运行记录时才继续，无 CI 或 CI 失败的旧版本不允许发布。当前生产发布查询按工作流名称、SHA 和成功结论校验；“上线 RAG 真实验收”的 success 不是部署授权，不能替代这项独立查询。

在发布国外网关前，工作流还会统一验证两台服务器的 Secrets/Variables、参数格式、受限 SSH + sudo 入口和两个 HTTPS 健康地址。任何一项缺失都在切版前停止，避免“国外已上线、国内才失败”的跨版本状态。

### 国内服务器首次接入

国内 SSH 恢复后，AI 按以下顺序执行一次性接入，不需要再向 GitHub 提供 root 密码：

1. 以控制台或现有管理员通道登录，先确认 `/data/xiangyang`、生产 `.env`、PM2 进程和 PostgreSQL 不变。
2. 创建无通用 sudo 权限的 `xiangyang-deploy` 用户，只安装 GitHub Actions 专用公钥。
3. 在服务器生成只读仓库 Key，私钥固定为 `/root/.ssh/xiangyang-github-read`，公钥登记为 GitHub read-only Deploy key。
4. 将 `deploy/server-bootstrap/domestic-release.sh` 安装为 root:root `0750` 的 `/usr/local/sbin/xiangyang-release`。
5. sudoers 只放行 `xiangyang-deploy ALL=(root) NOPASSWD: /usr/local/sbin/xiangyang-release domestic *`，用 `visudo -cf` 验证后设为 root:root `0440`。
6. 验证非法目标、非 40 位 SHA 和非 main 提交都会被拒绝；此阶段不执行真实发布。
7. 将受限 SSH 私钥和主机指纹写入 GitHub `production` Secrets，将主机、端口、用户写入 Variables。

国内服务器只从 `/data/xiangyang-source` 读取已验证的 main SHA；GitHub Actions 不再经 SSH 输入任意脚本。

## 测试环境现状与目标

**当前没有一套独立、可部署的测试环境。** GitHub 的 `CI` 是代码测试，`release-gate.yml` 是对 main 上已通过当前 `.github/workflows/ci.yml` 的 `CI`、且 run 的 `head_branch=main` 与 `head_sha` 精确匹配的 SHA 执行真实验收，二者都不等于独立 staging 服务器。

正式测试环境应建立 GitHub Environment `staging`，并与生产隔离：

| 项目 | 测试环境要求 |
| --- | --- |
| 业务路径 | 独立服务器，或至少独立目录、PM2 进程和端口 |
| 数据库 | 独立数据库与账号，不得连生产库 |
| 用户数据 | 使用脱敏快照或专用测试账号，不复制真实密码和 Token |
| 教材 | 只同步用于回归的少量受控教材，文件与数据库记录必须同步 |
| AI 网关 | 使用独立网关凭据、限额和审计标记 |
| 域名 | 独立 HTTPS 地址，例如 `staging-xiangyang.rippa.com` |

在 staging 的服务器、SSH、域名和独立数据库参数确认前，不创建假的“可发布”工作流，也不得把生产地址当作 staging。

## 域名与服务器边界

- 学生/教师/管理员网站域名应指向国内业务服务器。
- AI 网关使用独立子域名或明确独立路径，只允许国内业务服务器访问。
- 国外网关不部署前端、业务 API、PostgreSQL、教材原文或学生历史记录。
- 每个 HTTPS 域名的证书 SAN 必须包含实际访问的主机名，证书不匹配时禁止上线。

Environment secrets（仅敏感值）：

| 密钥 | 用途 |
| --- | --- |
| `DOMESTIC_SSH_PRIVATE_KEY` | GitHub Actions 登录国内服务器 |
| `DOMESTIC_SSH_KNOWN_HOSTS` | 国内服务器主机指纹 |
| `FOREIGN_SSH_PRIVATE_KEY` | GitHub Actions 登录国外服务器 |
| `FOREIGN_SSH_KNOWN_HOSTS` | 国外服务器主机指纹 |

Environment Variables（无敏感值）：

| 变量 | 用途 |
| --- | --- |
| `DOMESTIC_SSH_HOST/PORT/USER` | 国内业务服务器 SSH |
| `FOREIGN_SSH_HOST/PORT/USER` | 国外 AI 网关 SSH |
| `PRODUCTION_BASE_URL` | 国内学生端基础地址 |
| `FOREIGN_AI_GATEWAY_URL` | 国外网关公网路径，不含 `/health` |

## 发布和回滚

CI 通过后，如需真实教材验收，先在 Actions 从默认分支 `main` 手工运行“上线 RAG 真实验收”，输入该 main SHA。无 Environment 的验证阶段会先确认当前 run 来自 main、SHA 是 main 祖先，并查询当前 `.github/workflows/ci.yml` 的 `CI` 是否为 completed/success，且 `head_branch=main`、`head_sha` 与输入精确匹配；通过后才进入 `production` Environment 并执行验收。保存的 artifact 名为 `rag-release-gate-report-<SHA>`。

运行证据必须同时显示 workflow 路径 `.github/workflows/release-gate.yml`、`headBranch=main` 和输入 SHA 一致。GitHub 可以从 tag 或其他分支执行其各自保存的历史/自定义 workflow 版本；这些运行不构成本流程的验收证据。默认分支 YAML 无法单独消除这个平台边界。

随后在 Actions 手工运行“生产发布”，输入同一 40 位 commit SHA。流水线会按现有规则再次独立查询同一 SHA 的成功 `CI`，并按 SHA 拉取代码，不使用服务器上未提交的文件；不得将 release-gate success 用作发布凭据。生产发布当前按名称、SHA 和成功结论查询，不得把真实验收新增的 workflow path 与 `head_branch` 绑定写成生产发布的既有事实。

国内发布前自动生成 PostgreSQL custom dump 和应用文件备份。数据库备份位于 `/data/xiangyang-backups/<UTC时间>-pre-<SHA>/database.dump`，同目录包含 `database.dump.manifest.json`，记录大小和 SHA256。发布脚本在执行 Prisma 迁移前，会要求 `pg_dump` 成功、备份大于 1 KiB，并通过 `pg_restore --list` 归档结构检查。

手工生成一个不覆盖旧文件的数据库备份：

```bash
cd /data/xiangyang/backend
backup_dir="/data/xiangyang-backups/manual-$(date -u +%Y%m%dT%H%M%SZ)"
npx ts-node scripts/backup-postgres.ts \
  --output="$backup_dir/database.dump"
pg_restore --list "$backup_dir/database.dump" >/dev/null
```

`DATABASE_URL` 从服务器的 `backend/.env` 读取，不应出现在命令行、GitHub 或文档中。

应用或健康检查失败时会自动回滚应用文件；数据库迁移不自动逆转，因为自动恢复数据库会覆盖发布期间的新业务数据。恢复前必须停写、对当前库再做一份紧急备份，先在隔离数据库完成 `pg_restore --clean --if-exists --no-owner --no-privileges` 演练，再单独批准生产恢复。

### 备份覆盖范围

| 数据 | 发布前自动备份 | 说明 |
| --- | --- | --- |
| PostgreSQL 数据 | 是 | custom dump + manifest + 归档结构检查 |
| 前后端应用产物 | 是 | 用于发布失败时快速回滚 |
| `backend/uploads` 教材与学生附件 | **否** | 不会在发布中删除或覆盖，但目前缺少异机/对象存储备份 |
| 服务器 `.env` | **否** | 发布复用原文件；需单独加密备份 |

因此，现有机制是“发布恢复点”，不是完整灾备。完整备份还需要一个国内异机或对象存储目标，将数据库 dump、`backend/uploads` 和加密的运行时配置按日备份，并定期做隔离恢复演练。

国外 AI 网关用 `current` 软链接切换 release，健康检查失败时自动切回上一版。

## 完成定义

一次正式发布只有同时满足以下条件才算完成：

1. CI 全部通过；
2. `production` 审批通过；
3. 国外网关和国内业务健康检查通过；
4. 真实临时学生能选择教材、让 DeepSeek 回答、并打开原文引用；
5. GitHub 保留验收 JSON 作为发布证据。
