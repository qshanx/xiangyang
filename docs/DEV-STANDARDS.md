# 向阳学力 — 开发守则

> 版本: V1.0 | 生效: 2026-06-26

---

## 第一条：开发前必须运行健康检查

```bash
bash scripts/health-check.sh
```

全部 PASS 后才能开始业务功能开发。如有 FAIL 项，先修复再继续。

---

## 第二条：禁止操作清单

### ❌ 禁止 1：`taskkill //F //IM node.exe`

杀死所有 Node 进程会导致：
- 前端 Vite 被误杀 → `localhost:5173 ERR_CONNECTION_REFUSED`
- 后端 Nest 被误杀 → API 无法访问
- IDE 的 TS Server 被误杀 → 代码补全异常

**正确做法：** 按端口精确杀进程
```bash
# 查看占用端口的 PID
netstat -ano | findstr :5173
netstat -ano | findstr :3001

# 仅杀指定进程
taskkill /F /PID <进程ID>
```

或使用项目脚本：
```bash
bash scripts/stop-dev.sh
```

### ❌ 禁止 2：删除 node_modules 重装

**除非 package.json 变更，否则不要删除 node_modules。**

如果确实需要重装：
```bash
# 确认需要重装的原因
npm ls 错误包名

# 只重装需要的包
npm install 包名

# 最后手段才删除 node_modules
```

### ❌ 禁止 3：手动修改 package-lock.json

`package-lock.json` 由 npm 自动生成。手动修改会导致依赖版本不一致。

如需更新依赖：
```bash
npm install 包名@版本
```

### ❌ 禁止 4：修改 vite.config.js 的 proxy

前端代理配置 `/api → localhost:3001` 是基础设施，禁止随意修改。

如需要修改，先确认：
1. 后端 API 前缀是否变更
2. 是否影响已有页面请求
3. 是否影响生产环境部署

### ❌ 禁止 5：修改 .env 配置文件

环境变量配置由项目负责人统一管理。个人调试需求：
1. 新建 `.env.local` 覆盖（Vite 支持）
2. 或修改后告知团队同步

### ❌ 禁止 6：未验证直接提交

代码提交前必须：
```bash
# 后端类型检查
cd backend && npx tsc --noEmit

# 前端类型检查+构建
cd frontend && npx vue-tsc --noEmit && npx vite build

# 全链路检查
bash scripts/health-check.sh
```

---

## 第三条：端口管理

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 Vite | 5173 | 开发服务器 |
| 后端 Nest | 3001 | API 服务 |
| PostgreSQL | 5432 | 数据库 |
| Redis | 6379 | 缓存（可选） |

端口释放原则：
- 使用 `bash scripts/stop-dev.sh`
- 或 `taskkill /F /PID <PID>` 精确杀进程
- **禁止** `taskkill /IM node.exe /F`

---

## 第四条：AI 课程生成规范

1. 课程类型 Prompt 使用独立表 `course_generation_prompts`，不混用学生对话 Prompt
2. 三种课程类型各有独立 Prompt 规则
3. 每次生成记录 `prompt_logs/` 目录
4. 前端不允许显示学生对话 Prompt 下拉框

---

## 第五条：代码提交清单

提交前逐项确认：

- [ ] `vue-tsc --noEmit` 通过
- [ ] `tsc --noEmit`（后端）通过
- [ ] `vite build` 通过
- [ ] `nest build` 通过
- [ ] `bash scripts/health-check.sh` 全部 PASS
- [ ] 新增文件已纳入版本管理
- [ ] 删除功能已做引用检查
- [ ] 接口变更已更新文档

---

## 第六条：违规处理

| 违规行为 | 处理方式 |
|---------|---------|
| `taskkill //IM node.exe` | 立即停止工作，恢复服务进程 |
| 未验证直接提交 | 回退提交，补充验证 |
| 修改 package-lock 未告知 | 恢复文件，重新安装 |
| 跳过 health-check | 补跑检查，修复问题 |

---

*本守则所有开发者必须遵守，违反可能导致开发环境不可用。*
