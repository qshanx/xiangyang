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

## 四、启动方式

### 首次启动

```bash
# 1. 安装依赖
(cd backend && npm ci)
(cd frontend && npm ci)
(cd ocr-service && npm ci)

# 2. 数据库初始化
cd backend
npx prisma generate
npx prisma db push
npx ts-node --project prisma/tsconfig.json prisma/seed.ts

# 3. 课程生成 Prompt 模板
npx ts-node --project prisma/tsconfig.json prisma/seed-course-gen-prompts.ts

# 4. 本地 19:00 三角色演示（仅专用 demo 数据库，且需显式确认）
# 该 seed 还会配置学生可选的本地 Ollama 模型；选择别名 ollama:gemma4:latest。
npm run seed:demo-three-role

# 19:00 最小协作闭环（seed 输出的 studentId/taskId 填入教师页面）
# 1. 以教师角色打开 /teacher/collaboration-reminders，发送“开始”提醒。
# 2. 切换为学生角色，打开 /student/collaboration-reminders，点击“马上开始”。
# 3. 切回教师角色，点击“查看回执”，确认学生回执已显示。

# 19:00 教师任务闭环（仅专用 demo 后端进程，不写回 backend/.env）
# seed 已创建“19:00 演示数学课程 / 加法基础 / 两位数加法”的正式可发布范围。
# 下列随机值仅用于本地演示环境变量，不是账号或第三方凭据。
export COLLABORATION_REMINDER_CURSOR_SECRET="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))")"
export TEACHER_ASSIGNABLE_CONTENT_MODE=enabled
export TEACHER_ASSIGNABLE_CONTENT_CURSOR_SECRET="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))")"
export TEACHER_INTERVENTION_V2_MODE=enabled
export TEACHER_TASK_BATCH_WORKLIST_V2_MODE=enabled
export DEMO_TEACHER_TASK_CURSOR_KEY="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))")"
export TEACHER_TASK_BATCH_WORKLIST_CURSOR_KEYS="demo:${DEMO_TEACHER_TASK_CURSOR_KEY}"

# 1. 以教师角色打开 /teacher/tasks，选择“19:00 三角色演示班”。
# 2. 点击“发布任务”，选择“19:00 演示数学课程 / 加法基础”及“两位数加法”，发布给整班。
# 3. 切换学生角色，在今日任务完成新任务；切回 /teacher/tasks，确认任务卡的“执行”显示已完成 1 人。

# 5. 编译
(cd backend && npm run build)
(cd frontend && npm run build)
```

### 日常启动

```bash
# Git Bash 推荐方式：
bash scripts/start-dev.sh

# Windows 双击方式：
scripts\start-dev.bat
```

### 停止

```bash
bash scripts/stop-dev.sh        # Git Bash
scripts\stop-dev.bat            # CMD 双击
```

### 重启

```bash
bash scripts/restart-dev.sh     # Git Bash
scripts\restart-dev.bat         # CMD 双击
```

### 健康检查

```bash
# 开发前必须运行，全部 PASS 后才能开始业务开发
bash scripts/health-check.sh    # Git Bash
scripts\health-check.bat        # CMD 双击
```

---

## 五、开发流程

```
[1] bash scripts/health-check.sh     ← 全部 PASS 后才能继续
[2] 开发业务功能
[3] npm run build / vite build       ← 编译验证
[4] vue-tsc / tsc --noEmit           ← 类型检查
[5] bash scripts/health-check.sh     ← 回归验证
```

---

## 六、数据库操作

```bash
# Schema 变更后同步数据库
cd backend
npx prisma db push

# 生成 Prisma Client
npx prisma generate

# 查看数据库
npx prisma studio

# 创建迁移
npx prisma migrate dev --name 迁移名称
```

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

### Q: localhost:5173 ERR_CONNECTION_REFUSED

**原因：** Vite 进程被杀（如误用 `taskkill //IM node.exe`）

**解决：**
```bash
bash scripts/start-dev.sh
```

### Q: 后端 3001 无法启动

**原因：** 端口被占用 / 数据库未连接 / 编译产物过时

**解决：**
```bash
# 检查端口
netstat -ano | grep :3001

# 重新编译
cd backend && npm run build

# 检查数据库连接
psql -U postgres -h localhost -d xiangyang -c "SELECT 1"
```

### Q: Prisma 报错

**原因：** Schema 变更后 Client 未更新

**解决：**
```bash
cd backend && npx prisma generate && npx prisma db push
```

### Q: 前端类型检查报错

**解决：**
```bash
cd frontend && npx vue-tsc --noEmit
```

---

## 九、日志文件

| 文件 | 说明 |
|------|------|
| `backend.log` | 后端运行日志 |
| `frontend.log` | 前端运行日志 |
| `backend/prompt_logs/` | AI 课程生成 Prompt + 响应原文 |
