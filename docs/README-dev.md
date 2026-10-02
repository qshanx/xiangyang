# 向阳学力 — 开发环境标准化手册

> 版本: V1.0 | 更新: 2026-06-26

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

## 二、默认开发 Shell

**macOS / Linux / Git Bash（Windows 环境）**

选择原因：
1. 项目构建工具链（Node/npm/Prisma）原生支持 POSIX 路径风格，Git Bash 提供一致的 Unix 命令行体验
2. npm scripts 中大量使用 Unix 命令（`&&`、`|`、`sed`、`grep`），CMD 中需要改写
3. 团队在 Git Bash 中可以使用同一套 `.sh` 启动脚本
4. 兼容 Windows 和类 Unix 环境的生产部署

**禁止混用规则：**
- `.bat` 脚本：在 CMD/双击运行时使用（Windows 原生入口）
- `.sh` 脚本：在 Git Bash 中运行（**默认推荐**）
- 禁止在 Git Bash 中执行 `.bat` 指令语法（如 `//F` 双斜杠参数）
- 禁止在 CMD 中执行 `.sh` 指令语法（如 `$VAR` 变量引用）

---

## 三、目录结构

```
xiangyang/
├── scripts/               # 开发脚本（统一入口）
│   ├── start-dev.bat      # 启动（CMD版）
│   ├── stop-dev.bat       # 停止（CMD版）
│   ├── restart-dev.bat    # 重启（CMD版）
│   ├── check-env.bat      # 环境检查（CMD版）
│   ├── health-check.bat   # 健康检查（CMD版）
│   ├── start-dev.sh       # 启动（Git Bash版）
│   ├── stop-dev.sh        # 停止（Git Bash版）
│   ├── restart-dev.sh     # 重启（Git Bash版）
│   ├── check-env.sh       # 环境检查（Git Bash版）
│   └── health-check.sh    # 健康检查（Git Bash版）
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

整套本地联调唯一入口：

```bash
bash scripts/local-staging.sh status  # 查看健康、checkout、提交、后端构建与快照信息
bash scripts/local-staging.sh start   # 使用现有 xiangyang_staging，编译并启动
bash scripts/local-staging.sh stop
bash scripts/local-staging.sh sync    # 显式刷新真实服务器快照，覆盖独立 staging 库
```

日常测试使用已有的 `xiangyang_staging` 和真实账号。不要运行 seed、db push 或直接 npm dev 来替代这个环境。仅在明确需要刷新数据时执行 sync；不会因为没有历史快照元数据而自动覆盖现有库。

后端构建信息在启动准备完成后记录。前端读取当前 checkout，源码改变但后端未重建时，status 明确显示不一致。旧数据库若没有恢复元数据则显示未记录；不把目录中最近的 dump 当作实际恢复证明。状态信息不输出数据库连接凭据。

`start-dev.sh` / `stop-dev.sh` / `restart-dev.sh` 是兼容入口；Windows bat 不得绕过 staging 直接启动整套环境。

## 五、修改与验证

任务分支修改完成后运行 `bash scripts/local-ci.sh`，默认按实际影响执行部分 CI；需要诊断失败用例时运行最小检查。完成后合入本地 main，通过上述入口重新部署并验收，再按已授权范围向远端发布。

单个 Module 调试可使用其测试命令；单测通过、构建通过和健康就绪均不能替代完整用户路径验收。

## 六、数据库变更

结构变更使用已审阅的迁移，单独记录影响与验证。测试环境只操作独立 staging 库；不得以重新 seed 或 db push 的方式解决真实账号或数据缺失问题。

---

## 七、构建与发布

```bash
# 后端构建
cd backend && npm run build

# 前端构建
cd frontend && npm run build

# 生产启动
cd backend && node dist/main.js
# 前端 dist/ 由 Nginx 或静态服务器托管
```

---

## 八、常见问题

页面打不开、数据库未就绪或后端数据异常，先执行 `bash scripts/local-staging.sh status`，核对版本信息，再检查 `.local-staging/runtime` 的 backend/frontend/ocr 日志。需要重启时执行 start；需要刷新真实数据时才执行 sync。

版本不一致时重新 start；数据库快照信息未记录不代表数据库为空，也不能据此自动恢复或新建测试账号。

## 九、日志与元数据

- `.local-staging/runtime/backend.log`、`frontend.log`、`ocr.log`
- `.local-staging/runtime/backend-build.json`：实际构建提交、源码指纹及时间
- `.local-staging/runtime/database-snapshot.json`：成功恢复的快照标识、校验与时间

这些本地文件不提交仓库。元数据缺失或不可读取时明确显示未知。
