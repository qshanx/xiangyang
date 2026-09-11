# GitHub 标签发布手册

## 结论

正式链路是：

```text
本地验证 -> Pull Request -> main
-> production 人工审批 -> 国内业务服务（先备份数据库）
```

国内服务器保留网页、业务 API、数据库、教材和学生数据；当前 AI 模型经已配置的外部中转访问，生产发布不部署或探测国外网关。

## Git 边界

私有仓库包含源码、Prisma 迁移、测试、CI/CD 和运维文档。以下内容禁止上传：

- 服务器 `.env`、API Key、SSH 私钥、数据库密码；
- 教材 PDF、用户上传文件、学生数据；
- PostgreSQL dump、运行日志、云解析报告和交付压缩包。

`scripts/repository-safety-check.sh` 会在本地预检中拦截超大文件、私钥和真实 `.env`。

GitHub 不对日常推送运行 CI。发布工作流只负责国内业务服务的备份、迁移、切换和健康/静态资源检查；代码回归在本地执行。数据依赖的教材问答与原文溯源可按需单独对生产数据执行，不作为发布成败门禁。

## GitHub 一次性配置

1. 创建私有仓库，默认分支设为 `main`。
2. 为 `main` 开启 Pull Request 审核保护；不配置 GitHub CI 必须通过。
3. 创建 `production` Environment，配置必须审批人。
4. 在国内服务器生成只读 SSH key，将公钥添加为仓库 Deploy key，不允许写入。
5. 将 GitHub 发布公钥加入国内服务器 `authorized_keys`，私钥只保存为 GitHub Environment secrets。

> GitHub 只负责接收 `release-*` 标签并调度发布。它不会替代本地验证，也不能阻止拥有仓库写权限的人跳过本地检查；发布标签必须由负责人员在本地检查通过后创建。

手工运行“国内中转生产发布”工作流只会校验并发布国内业务服务；AI 中转是运行时外部依赖，不会被 GitHub Actions 重启、部署或探测。日常 `release-*` 标签同样只发布国内业务服务。

### 国内服务器首次接入

国内 SSH 恢复后，AI 按以下顺序执行一次性接入，不需要再向 GitHub 提供 root 密码：

1. 以控制台或现有管理员通道登录，先确认 `/data/xiangyang`、生产 `.env`、PM2 进程和 PostgreSQL 不变。
2. 创建无通用 sudo 权限的 `xiangyang-deploy` 用户，只安装 GitHub Actions 专用公钥。
3. 在服务器生成只读仓库 Key，私钥固定为 `/root/.ssh/xiangyang-github-read`，公钥登记为 GitHub read-only Deploy key。
4. 将 `deploy/server-bootstrap/domestic-release.sh` 安装为 root:root `0750` 的 `/usr/local/sbin/xiangyang-release`。
5. sudoers 只放行 `xiangyang-deploy ALL=(root) NOPASSWD: /usr/local/sbin/xiangyang-release domestic *`，用 `visudo -cf` 验证后设为 root:root `0440`。
6. 验证非法目标、非 40 位 SHA、非 main 提交和不是当前 `origin/main` 最新提交的 SHA 都会被拒绝；此阶段不执行真实发布。
7. 将受限 SSH 私钥和主机指纹写入 GitHub `production` Secrets，将主机、端口、用户写入 Variables。

国内服务器只从 `/data/xiangyang-source` 读取已验证的 main SHA；GitHub Actions 不再经 SSH 输入任意脚本。

### 仅前端静态发布

`国内前端静态发布` 工作流只接受当前 `main` 的最新完整 SHA。它与全量国内发布共用一个发布队列；在 GitHub 先锁定依赖、运行前端回归并构建，再通过 `domestic-frontend <SHA>` 调用服务器固定程序。服务器也会再次核对 SHA 仍等于当前 `origin/main`，因此历史提交和旧标签不能覆盖已上线的新版本。服务器只归档该 SHA 的 `frontend/` 目录，备份并替换 `/data/xiangyang/frontend/dist` 与 `/var/www/xiangyang/frontend/dist`，不读取运行时 `.env`，不连接数据库，不运行 Prisma，不重启 PM2。

该通道的信任前提是：受保护 `main` 上、经 `production` 审批的发布源码可信；它隔离业务运行时操作，不把已获仓库维护权限的恶意代码视为可防御的攻击者。首次启用必须由服务器管理员将仓库内更新后的 `deploy/server-bootstrap/domestic-release.sh` 安装到固定路径，并在 sudoers 中仅额外放行 `xiangyang-deploy` 对 `xiangyang-release domestic-frontend *` 的调用；不得把 GitHub 或部署账号扩展为通用 root Shell。发布失败时脚本只恢复前端静态文件恢复点。

## 测试环境现状与目标

**当前没有一套独立、可部署的测试环境。** 本地 `scripts/pre-release-check.sh --ci` 是代码验证；`release-gate.yml` 是对已发布 main SHA 的真实验收，二者都不等于独立 staging 服务器。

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
- AI 中转地址由国内业务服务运行时配置使用；发布工作流不管理其服务器、模型凭据或部署生命周期。
- 每个 HTTPS 域名的证书 SAN 必须包含实际访问的主机名，证书不匹配时禁止上线。

Environment secrets（仅敏感值）：

| 密钥 | 用途 |
| --- | --- |
| `DOMESTIC_SSH_PRIVATE_KEY` | GitHub Actions 登录国内服务器 |
| `DOMESTIC_SSH_KNOWN_HOSTS` | 国内服务器主机指纹 |

Environment Variables（无敏感值）：

| 变量 | 用途 |
| --- | --- |
| `DOMESTIC_SSH_HOST/PORT/USER` | 国内业务服务器 SSH |
| `PRODUCTION_BASE_URL` | 国内学生端基础地址 |
| `FOREIGN_AI_GATEWAY_URL` | 历史变量名；国内业务运行时的 AI 中转基地址，不由发布工作流读取 |

## 发布和回滚

发布人员在本地完成检查后，从 `main` 手工运行“国内中转生产发布”并输入唯一的 40 位 commit SHA。工作流验证该 SHA 属于 `main` 后按其发布；不会使用服务器上的未提交文件。教材 RAG 真实验收如需执行，应作为单独操作并使用生产实际存在的教材/知识库范围。

国内发布前自动生成 PostgreSQL custom dump 和应用文件备份。数据库备份位于 `/data/xiangyang-backups/<UTC时间>-pre-<SHA>/database.dump`，同目录包含 `database.dump.manifest.json`，记录大小和 SHA256。发布脚本在执行 Prisma 迁移前，会要求备份成功、备份大于 1 KiB，并通过与数据库同版本的 `pg_restore --list` 归档结构检查。

若 Prisma 报出未完成的“学生上传错题”迁移，发布会输出该迁移记录及相关表、索引、外键的只读状态。只有同时满足“失败日志为已知的 PostgreSQL `42P07` 索引名截断冲突”且“该迁移的目标对象均不存在”时，发布脚本才将该失败记录标为 rolled back 并重新执行迁移；其他任意失败保持失败、不会切换应用文件，也不会自动 resolve。

手工生成一个不覆盖旧文件的数据库备份：

```bash
cd /data/xiangyang/backend
backup_dir="/data/xiangyang-backups/manual-$(date -u +%Y%m%dT%H%M%SZ)"
npx ts-node scripts/backup-postgres.ts \
  --output="$backup_dir/database.dump"
pg_restore --list "$backup_dir/database.dump" >/dev/null
```

`DATABASE_URL` 从服务器的 `backend/.env` 读取，不应出现在命令行、GitHub 或文档中。

若生产数据库运行在 Docker，而服务器系统自带的 PostgreSQL 客户端版本较低，则由服务器管理员在同一份受限 `backend/.env` 中设置 `PG_BACKUP_DOCKER_CONTAINER=<postgres-container-name>`。发布入口以 root 身份调用该容器内的同版本 `pg_dump`/`pg_restore`，但 GitHub 和 `xiangyang-deploy` 均不会获得 Docker 或 root 权限。容器名不是密钥；不要把 `DATABASE_URL`、密码或 Docker inspect 输出提交到仓库。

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

1. 发布人员已完成本地预检；
2. `production` 审批通过；
3. 国内业务健康检查通过；联动网关发布时，国外网关也须健康；
4. 真实临时学生能选择教材、让 DeepSeek 回答、并打开原文引用；
5. GitHub 保留验收 JSON 作为发布证据。
