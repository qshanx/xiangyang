# 向阳学力 — 开发守则

> 版本: V1.1 | 更新: 2026-10-03 | 环境入口见 [README-dev.md](README-dev.md)，CI 与授权以 [AGENTS.md](../AGENTS.md) 和 [local-ci.md](local-ci.md) 为准。

---

## 第一条：按任务范围准备开发环境

源码修改、文档和单组件测试无需先启动整套服务。需要完整服务联调或本地验收时，使用隔离环境唯一入口：

```bash
bash scripts/local-staging.sh start
bash scripts/local-staging.sh status
```

需要刷新测试数据时使用 `bash scripts/local-staging.sh sync`。`health-check.sh` 仅为 `local-staging.sh status` 的兼容入口；状态检查不能替代功能路径验收。

---

## 第二条：禁止操作清单

### ❌ 禁止 1：`taskkill //F //IM node.exe`

杀死所有 Node 进程会导致：
- 前端 Vite 被误杀 → `127.0.0.1:5181 ERR_CONNECTION_REFUSED`
- 后端 Nest 被误杀 → API 无法访问
- IDE 的 TS Server 被误杀 → 代码补全异常

**正确做法：** 通过隔离环境钩子停止整套服务，由入口管理其进程：

```bash
bash scripts/local-staging.sh stop
```

`scripts/stop-dev.sh` 只作兼容转发。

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

前端 `/api` 代理配置是基础设施，禁止随意修改；隔离联调的后端地址 `127.0.0.1:3011` 由本地部署钩子注入。

如需要修改，先确认：
1. 后端 API 前缀是否变更
2. 是否影响已有页面请求
3. 是否影响生产环境部署

### ❌ 禁止 5：修改 .env 配置文件

环境变量配置由项目负责人统一管理。整套本地联调不直接以日常 `backend/.env` 启动，配置由 `local-staging.sh` 内部复制并隔离覆写；单组件调试使用脱敏示例或明确指定的专用测试配置。

### ❌ 禁止 6：未验证直接提交

代码稳定后通过统一入口按实际影响范围验证：
```bash
bash scripts/local-ci.sh
```

默认自动规划受影响组件的部分 CI，类型检查、测试与构建由该入口执行；不要求每次无条件编译前后端。全量需阿磊对本次任务明确同意。实际范围、证明与 PR 衔接见 [local-ci.md](local-ci.md)。

---

## 第三条：端口管理

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 Vite | 5181 | 隔离开发服务器 |
| 后端 Nest | 3011 | 隔离 API 服务 |
| OCR | 3091 | 隔离 OCR 服务 |
| PostgreSQL | 55433 | 独立 `xiangyang_staging` 数据库 |

端口释放原则：
- 使用 `bash scripts/local-staging.sh stop`（`stop-dev.sh` 为兼容入口）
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

- [ ] `bash scripts/local-ci.sh` 默认规划的受影响组件全部通过，已记录实际范围与未检查范围
- [ ] 涉及完整服务路径时，通过隔离环境完成对应功能验收并记录证据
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
| 未完成受影响范围验证 | 通过 `local-ci.sh` 补齐检查，修复问题 |

---

*本守则所有开发者必须遵守，违反可能导致开发环境不可用。*
