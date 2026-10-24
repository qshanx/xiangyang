# 向阳学力 — 开发环境标准化手册

> 更新: 2026-10-03 | 验证与授权见 [local-ci.md](local-ci.md) 和 [AGENTS.md](../AGENTS.md)。

---

## 一、技术栈

| 组件 | 版本 | 说明 |
|------|------|------|
| Node.js | 22+（生产镜像使用 24） | 运行环境 |
| npm | 10+ | 包管理 |
| PostgreSQL | 16.14 | 数据库 |
| Prisma | 5.22.0 | ORM |
| NestJS | 10.x | 后端框架 |
| Vue 3 | 3.x | 前端框架 |
| Vite | 5.4.21 | 前端构建 |
| Element Plus | 最新 | UI 组件库 |

---

## 二、开发与本地验收平台

单组件构建和测试使用 POSIX Shell。整套本地 staging 入口目前依赖 macOS 的 launchctl；Windows bat 入口拒绝直启，Linux/Git Bash 不能绕过 staging 另启整套环境。

本地部署只使用第四节的 local-staging 入口，兼容 start/stop/restart 脚本转发到它。

---

## 三、目录结构

```
xiangyang/
├── scripts/               # 开发脚本（统一入口）
│   ├── local-staging.sh  # 本地部署唯一入口
│   ├── start-dev.bat      # 拒绝绕过 staging 直启
│   ├── stop-dev.bat       # Windows 兼容入口
│   ├── restart-dev.bat    # 拒绝绕过 staging 直启
│   ├── check-env.bat      # 环境检查（CMD版）
│   ├── health-check.bat   # 转发 staging status，失败返回非零
│   ├── start-dev.sh       # 转发 staging start
│   ├── stop-dev.sh        # 转发 staging stop
│   ├── restart-dev.sh     # 转发 staging start
│   ├── check-env.sh       # 环境检查（Git Bash版）
│   └── health-check.sh    # 转发 staging status，失败返回非零
├── backend/               # NestJS 后端
│   ├── src/               # 源码
│   ├── prisma/            # 数据库 Schema + Seed
│   ├── dist/              # 编译产物
│   └── prompt_logs/       # AI 生成 Prompt 日志
├── frontend/              # Vue 3 前端
│   ├── src/               # 源码
│   └── dist/              # 构建产物
├── README.md
├── README-dev.md          # 本文件
└── DEV-STANDARDS.md       # 开发守则
```

---

## 四、本地部署与数据库

首次 start 前由项目负责人预先配置 `backend/.env`；仅执行 sync 时，还需项目负责人预置快照脚本 `.local-staging/create-remote-snapshot.sh`，并配置 `.local-staging/remote.env` 及对应 SSH 凭据。钩子内部复制基础配置，再隔离覆写数据库、端口和资产路径；Agent 不手工读取或修改真实 `.env`。专用验收实例可由负责人通过 `.local-staging/instance.env` 配置，实际实例、端口和数据库以 status 输出为准。

整套本地联调唯一入口：

```bash
bash scripts/local-staging.sh status  # 查看健康、checkout、提交、后端构建与快照信息
bash scripts/local-staging.sh start   # 使用现有 xiangyang_staging，编译并启动
bash scripts/local-staging.sh stop
bash scripts/local-staging.sh sync    # 显式刷新真实服务器快照，覆盖独立 staging 库
```

日常测试使用已有的 `xiangyang_staging` 和真实账号。不要运行 seed、db push 或直接 npm dev 来替代这个环境。仅在明确需要刷新数据时执行 sync；不会因为没有历史快照元数据而自动覆盖现有库。

远端不可用而需要独立验收时，可使用现有本地 staging 的一致性快照。在目标实例的私有 `.local-staging/instance.env` 同时显式配置 `LOCAL_STAGING_SNAPSHOT_FILE`（可读绝对路径）与 `LOCAL_STAGING_SNAPSHOT_SHA256`（64 位小写十六进制），仍运行 `bash scripts/local-staging.sh sync --owner issue:编号`。钩子先复制到目标实例、校验 SHA256 和 PostgreSQL archive 格式，成功后才进入原恢复流程；任一校验失败不触及数据库。来源、哈希和实际恢复时间照常记录，文件名标为本地来源，不冒充本轮生产同步。入口不自动寻找或选择最近快照；需要恢复远端同步时移除这两个私有配置项。快照与配置均不得进入 Git。

原任务已 `stop --release` 的同一实例如需迁移前端端口，配置好新端口后使用 `start --inherit --rebind-frontend`。此显式入口只允许原持有任务改变前端端口，要求数据库快照身份一致、新端口空闲且原应用已停止；数据库、后端、OCR、gateway 模式和实例归属不能同时改变。已经释放给其他应用使用的旧前端端口不再由本实例停止或占用。

后端构建信息在启动准备完成后记录。前端读取当前 checkout，源码改变但后端未重建时，status 明确显示不一致。旧数据库若没有恢复元数据则显示未记录；不把目录中最近的 dump 当作实际恢复证明。状态信息不输出数据库连接凭据。

`start-dev.sh` / `stop-dev.sh` / `restart-dev.sh` 是兼容入口；Windows bat 不得绕过 staging 直接启动整套环境。`health-check.sh` / `health-check.bat` 只转发同一 status；任一隔离数据库或服务检查失败时返回非零，并继续输出其他状态。

## 五、修改与验证

源码修改、文档和单组件测试无需先启动整套服务；完整联调和本地验收使用第四节的隔离入口。任务分支稳定后运行 `bash scripts/local-ci.sh`，默认自动规划实际受影响组件的部分 CI；需要诊断失败用例时运行最小检查，全量须阿磊对本次任务明确同意。验证后按第七节的已授权流程发布。

单个 Module 调试可使用其测试命令；单测通过、构建通过和健康就绪均不能替代完整用户路径验收。

UI 修改先读 [当前设计系统](ui-design-system.md) 与 [组件使用合同](../frontend/src/components/README.md)，从生产页面范例选组件，并分别检查 garden / smart-blue、手机和电脑。根目录 `design.md` 是 Meadow 历史说明，当前主题规则见这两个入口。

只核对共享组件状态时，可在 `frontend/` 运行 `npm run preview:student-ui`，打开 `http://127.0.0.1:5198/prototype/ui-components`。它使用真实组件与示例数据，仅在此预览模式注册；普通 dev 和生产无此入口。录音状态、可用性提示和完成反馈在这里仅用于展示，真实录音、朗读和学习记录仍须通过第四节的 staging 用户路径验收。

## 六、数据库变更

结构变更使用已审阅的迁移，单独记录影响与验证。测试环境只操作独立 staging 库；不得以重新 seed 或 db push 的方式解决真实账号或数据缺失问题。

---

## 七、构建与发布

生产发布使用仓库的已验证 PR 与部署流程，具体证明要求见 [local-ci.md](local-ci.md)。阿磊明确授权提交、推送、合并或发布后，在干净任务提交运行默认 CI，通过 `bash scripts/verified-pr.sh create "标题" 正文文件` 推送并登记证明、创建关联 Issue 的 PR；已获合并授权时使用 `bash scripts/verified-pr.sh merge PR编号`。

合并产生的新提交须重新验证并登记对应 `local-ci` 成功记录，再按已授权发布入口部署。GitHub Actions 保留部署及独立生产验收；本地联调始终使用第四节入口。CI、构建和健康就绪不能替代专项线上路径验收。

```bash
# 只需要生成本机构建产物时，选择一个组件；首次会安装锁定依赖
bash scripts/local-ci.sh --build backend
bash scripts/local-ci.sh --build frontend

# 按实际影响范围执行测试、类型检查与构建
bash scripts/local-ci.sh
```

日常 staging `start` 先离线检查三个组件的完整安装依赖树及 Prisma Client，加载前端开发配置/插件、Sass 与后端/OCR 运行依赖，并完成后端编译，再停止旧实例并切换；依赖缺失或编译失败保留旧服务。前端预检使用真实 Vite 解析浏览器入口并预打包声明运行依赖，在临时目录检查静态依赖图；结束删除临时缓存，不覆盖运行中实例的 `.vite` 缓存，不监听端口。首次准备或依赖/Schema 变化时先停止自己的 staging，再运行 `--build backend` 更新依赖及 Client。

仅构建输出分别在 `backend/dist` 和 `frontend/dist`；不运行测试、不签发或替换 CI 成功证明。缓存按组件保留最新一份，位于 `.runtime/build-cache/`，源码、编译配置、依赖锁、Node/npm、平台、构建参数变化会重新构建；产物缺失可从校验后的缓存恢复，缓存损坏则重建。前端真实 `.env*` 仅以文件元数据参与缓存失效，缓存不保存配置原文。构建中断若遗留 `.runtime/build-cache/<组件>.lock`，先确认对应构建进程已退出，再清理该锁；不要删除其他正在运行任务的锁。

本地整套服务始终由 `local-staging.sh` 启动。生产发布须沿用已授权的受限部署流程，校验对应提交的本地 CI 成功证明；PR 与发布衔接见 [local-ci.md](local-ci.md)。

---

## 八、常见问题

页面打不开、数据库未就绪或后端数据异常，先执行 `bash scripts/local-staging.sh status`，核对版本信息，再检查 `.local-staging/runtime` 的 backend/frontend/ocr 日志。需要重启时执行 start；需要刷新真实数据时才执行 sync。

版本不一致时重新 start；数据库快照信息未记录不代表数据库为空，也不能据此自动恢复或新建测试账号。

## 九、日志与元数据

- `.local-staging/runtime/backend.log`、`frontend.log`、`ocr.log`
- `.local-staging/runtime/backend-build.json`：实际构建提交、源码指纹及时间
- `.local-staging/runtime/database-snapshot.json`：成功恢复的快照标识、校验与时间

这些本地文件不提交仓库。元数据缺失或不可读取时明确显示未知。

## 从家里本机构建并发布

已准备 `bash scripts/local-release.sh domestic-frontend <完整main-SHA>`（仅前端）和 `domestic`（全量）入口，默认构建包由本机经公网 SSH 直接传给服务器，无需公司内网；`--via-github` 才经 GitHub 附件和 Actions。首次使用需合入代码、升级服务器固定入口，并准备干净版本的本地 CI 证明；当前未完成线上启用。`--prepare` 仅打包，默认命令直接执行生产发布。前置条件、签名配置及回滚见 [发布手册](GitHub-CI-CD发布手册.md#本机构建与公网产物发布)。
