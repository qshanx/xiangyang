# GitHub 生产发布手册

## 结论

正式链路是：

```text
本地验证 -> Pull Request -> main
-> production 人工审批 -> 国内业务服务（数据库备份独立管理）
```

国内服务器保留网页、业务 API、数据库、教材和学生数据；当前 AI 模型经已配置的外部中转访问，生产发布不部署或探测国外网关。

## Git 边界

私有仓库的 Git 历史包含源码、Prisma 迁移、测试、CI/CD 和运维文档。以下内容禁止提交到源码历史：

- 服务器 `.env`、API Key、SSH 私钥、数据库密码；
- 教材 PDF、用户上传文件、学生数据；
- PostgreSQL dump、运行日志、云解析报告和交付压缩包。

运行时密钥、教材/用户文件和数据库备份也不得放入 Release 附件。下方产物通道只允许签名后的 dist 构建文件。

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

`国内前端静态发布` 工作流只接受当前 `main` 的最新完整 SHA。它与全量国内发布共用一个发布队列；先在本地完成 CI，GitHub 校验签名的 local-ci 状态，再通过 `domestic-frontend <SHA>` 调用服务器固定程序。服务器也会再次核对 SHA 仍等于当前 `origin/main`，因此历史提交和旧标签不能覆盖已上线的新版本。服务器只归档该 SHA 的 `frontend/` 目录及其引用的后端公开类型契约，备份并替换 `/data/xiangyang/frontend/dist` 与 `/var/www/xiangyang/frontend/dist`，不读取运行时 `.env`，不连接数据库，不运行 Prisma，不重启 PM2。

该通道的信任前提是：受保护 `main` 上、经 `production` 审批的发布源码可信；它隔离业务运行时操作，不把已获仓库维护权限的恶意代码视为可防御的攻击者。首次启用必须由服务器管理员将仓库内更新后的 `deploy/server-bootstrap/domestic-release.sh` 安装到固定路径，并在 sudoers 中仅额外放行 `xiangyang-deploy` 对 `xiangyang-release domestic-frontend *` 的调用；不得把 GitHub 或部署账号扩展为通用 root Shell。发布失败时脚本只恢复前端静态文件恢复点。

### 本机构建与公网产物发布

发布以最终主干提交和该版本的有效签名 CI 证明为前置。发布负责人按[批次发布流程](local-ci.md#批次发布流程)准备版本与证明，再进入以下步骤。默认发布无需启动本地 staging、同步快照，或为了做诊断先开远端 PR。需要重跑局部测试时直接用本地诊断入口，已有 PR 且需绑定其 head 时再使用 `--pr`。正式变更的 Issue、PR 和签名要求照常适用。

该通道的代码已准备；服务器固定入口需要管理员升级后才能使用，尚未完成真实线上验收。默认从家里本机通过公网 SSH 直接上传服务器并执行发布，不经过 GitHub 附件或 Actions，也不需要公司内网。直接发布由执行本机命令的操作人和既有受限 SSH 权限控制，不经过 GitHub Environment 审批队列；GitHub 仍用于校验 main SHA 和已登记的 local-ci 状态。显式 `--via-github` 才走附件中转及原有 production 工作流。

前置条件：干净的精确 `main` 提交、本地 CI 成功记录及已登记的可信 `local-ci` 状态；本机构建使用 Node 22，服务器接收端使用 Node 22 或更新版本（2026-10-23 只读确认当前为 Node 24.15.0）；本机还需已登录且可读取仓库状态的 `gh`；--via-github 另需附件上传和工作流调度权限。签名沿用 `LOCAL_CI_SIGNING_KEY_FILE`、`LOCAL_CI_SIGNER_ID`、`LOCAL_CI_RUNNER_ID`，公钥注册表中的 `releaseTargets` 还须授权对应目标。若环境变量未配置，入口会加载 `~/.config/xiangyang/local-ci/signer.env`。不要把私钥内容写入脚本、Issue 或附件。

```bash
# 在已经验证的 main 工作区
release_sha="$(git rev-parse HEAD)"
node deploy/scripts/release-version.cjs read https://xiangyang.rippa.com
bash scripts/local-release.sh auto "$release_sha" --prepare
# 用上一条输出的 SHA256，经受限 SSH 发布原包
bash scripts/local-release.sh auto "$release_sha" --deploy-prepared "$bundle_sha256"
# 需要 production 审批时可以经 GitHub 晋级同一原包
bash scripts/local-release.sh auto "$release_sha" --deploy-prepared "$bundle_sha256" --via-github
```

`--prepare` 生成并回读压缩包，校验完整包摘要、签名和首页所需的 JS/CSS 都在包内。取得输出的 SHA256 后，从同一工作区执行 `--deploy-prepared`。该命令再次检查精确 main 和可信 CI、按摘要读取原包并验包，随后直接发送原字节。构建、打包和签发只在准备阶段发生。GitHub 中转可复用已上传且摘要相同的附件。依赖安装、重新构建和业务验收各有自己的验证记录，包级校验记录的是实际归档及入口文件。

`auto` 根据正式站实际回读的前后端 SHA 决策。只有两个版本都是目标提交的祖先，且相对两个运行版本的累积差异只在 `frontend/src` 的样式文件中，才选 `domestic-frontend`。带此声明的签名包在服务器切换前还会重新核对生产版本和差异。其他情况走 `domestic`，包括首轮尚无回执、业务与配置有变化或无法验证线上版本。显式指定目标的兼容入口仍可用。部署操作需要既有授权。

本地隔离 checkout 位于 `.runtime/local-release/source`，保留锁定依赖和构建缓存。构建环境只继承 PATH、HOME、TMPDIR 及明确的公开构建开关。默认读取目标提交的 `VITE_AI_LEARNING_ROUND_SURFACE`，接收端按生产配置复核。

线上后端在启动时从编译目录加载完整提交，`/api/health` 的 `data.releaseSha` 返回该值。线上前端从公开的 `/release-version.json` 返回完整提交及首页和入口 JS/CSS 的 SHA256。服务器从真实入口回读并逐项核对。组件分开发布后两个 SHA 可以不同。没有版本标记的旧部署显示未知，首次常规发布后才有两份可验证标记。应用回滚随各自 `dist` 恢复旧文件和回执，回滚后可用上面只读命令复核。

直接模式优先使用 `DOMESTIC_SSH_ALIAS`；否则使用 `DOMESTIC_SSH_HOST/PORT/USER`，缺省从 GitHub production 的非敏感 Variables 读取。密钥路径可用 `DOMESTIC_SSH_IDENTITY_FILE` 指定；无 alias 且未指定时复用本机已有的 `~/.ssh/xiangyang-actions-deploy`，否则采用 SSH 默认认证。始终校验已知主机指纹，不自动登记新公钥或扩大 sudo 权限。2026-10-23 已使用这把现有密钥只读登录成功，受限账号只允许 domestic/domestic-frontend 固定入口。

上传包仅含目标组件的 `dist`，清单绑定仓库、SHA、Git tree、目标、构建开关、Node 版本、签发人、有效期和逐文件 SHA256，并携带服务器可独立验签的同版本 CI 成功证明。本机在发送前查询最新 local-ci 状态；服务器校验的是签名快照，不自行请求 GitHub API。包有效期不超过 7 天且不超过 CI 证明到期时间，传输上限 128 MiB、接收时限 5 分钟，解压 JSON 上限 256 MiB（当前前端公开资源约 66 MiB，需计入视频等静态文件）；文件路径限定在 backend/frontend 的 dist 内，禁止链接、隐藏文件、原生 `.node`、密钥/数据库扩展名和路径逃逸。Mac 的 node_modules、Prisma 二进制及开发配置不会上传。完整包摘要通过受限 SSH 参数锁定；包被替换、缺失、签名/CI 证明过期或参数不匹配均失败，不能退回服务器编译。

国内前后端如要求只替换应用，用 `XIANGYANG_RELEASE_APP_ONLY=1 bash scripts/local-release.sh domestic "$release_sha" --via-github`，或以同一变量配合 `--prepare` 先打包。模式由产物签名绑定，无需扩大服务器入口权限。服务器必须核对已部署的 package、依赖锁和 Prisma 文件、现有运行环境及 PostgreSQL 就绪状态；不满足即停止，不退回常规发布。仅切换前后端 dist，保留依赖、配置和数据库；不执行恢复、迁移、种子、教材入库、网关或 OCR 发布。普通构建包走常规发布。

仅 `--via-github` 模式：工作流在等待 production 审批后再次校验最新 `local-ci` 状态，然后从 `build-<SHA>` 下载精确附件，经原有受限 SSH 以 stdin 传给 `xiangyang-release <domestic|domestic-frontend> <SHA> --artifact <SHA256>`。服务器仍要求当前 origin/main，先校验传输摘要，再校验清单签名并写入空的 dist。完整发布沿用 `/data/xiangyang-releases/<SHA>`，保持 OCR/Pi 的路径和镜像身份契约；重复同 SHA 时只先清理该源码发布副本的 backend/frontend dist，不清理正在运行的应用目录。后端准备 Linux 依赖、生成 Prisma 并执行数据库迁移；数据库备份独立管理，不在每次发布时生成；前端不安装依赖或编译，后端跳过 TypeScript 编译。旧的不带产物参数的发布方式继续可用。

首次启用须将经审查版本的 `deploy/server-bootstrap/domestic-release.sh` 安装到服务器 `/usr/local/sbin/xiangyang-release`（root:root，0750），保留原有 `domestic *` / `domestic-frontend *` sudoers 范围，不授予通用 shell。安装前备份原程序；安装后只读执行 `sudo -n /usr/local/sbin/xiangyang-release domestic artifact-protocol`，应返回 `xiangyang-artifact-v1`。旧入口不能证明支持协议时，工作流停止，不能以“发布成功”掩盖重复编译。服务器升级和首次实际发布须已有授权。2026-11-07 固定入口已升级并经受限账号验证协议；精确版本 `49f5787b53fb8c260fa63ea817dfd082af8889cf` 已完成一次本机构建产物直传发布，日志和边界见 Issue #1083。

本地和服务器发布日志分别输出主要阶段耗时；完整发布的 Linux 依赖首次按锁文件安装并保存服务器缓存；锁文件、运行环境或配置变化、缓存校验失败时重新安装。缓存只保存服务器生成的 Linux 依赖，Prisma 每次重新生成；裁剪跳过在线审计，切换准备在同文件系统内移动依赖目录，否则复制。日志单独记录切换前启动、文件准备、应用重启和健康检查耗时。发布不再生成数据库备份；数据库迁移、业务与健康检查和应用回滚仍执行。

服务器接收文件为 root 专有临时文件，任务退出时删除；失败沿用原有应用恢复点，不自动恢复数据库。停用产物后可继续使用不带产物参数的 SHA 构建方式（仍要求当前 main；业务回退须先形成新的 main 回退提交），或恢复原固定程序并停用产物参数。GitHub 附件和本机 `.runtime/local-release` 不自动清理，按实际发布留存需要手动清理；过期包应重新构建签发。生产速度、迁移与真实业务路径仍需首次线上发布验收。

## 测试环境现状与目标

**当前没有一套独立、可部署的远端测试环境。** 本地代码验证使用 `bash scripts/local-ci.sh`，所选检查自行启动临时测试服务。端口权限问题走[本机端口预检](local-ci.md#本机端口预检)的恢复流程。只有任务需要整套本地联调时才使用[本地 staging](README-dev.md)，已有可用隔离库就直接启动，只有确实需要刷新数据时才同步快照。`release-gate.yml` 针对已发布版本执行生产只读健康检查。真实教材回读、问答及来源核验见[教材部署与验收流程](textbook-deployment-workflow.md)。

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

数据库备份由管理员独立安排，日常发布不再生成数据库 dump；发布仍保留应用文件回滚副本。同盘时在切换时移动旧应用目录，跨盘时回退为复制。需要新备份才能执行的一次性 RAG 切换、测试账号清理和教材导入仍会在缺失备份时停止，不会跳过各自检查。数据库迁移不会自动生成恢复点。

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
| PostgreSQL 数据 | 否 | 由管理员独立安排与验证，发布不生成恢复点 |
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
