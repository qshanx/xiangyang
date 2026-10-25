# AI 教练与错题本回归

关联 #619。核心 CI 与本地执行共用 `scripts/core-learning-suites.json`，不使用全仓历史失败白名单。

## 本地运行

需要 Node 22、npm、Chrome，以及 PATH 中的 PostgreSQL 16 工具（initdb、pg_ctl、createdb）。在独立工作区执行：

```bash
bash scripts/run-core-learning-ci.sh
```

入口按照锁文件安装依赖，生成 Prisma 客户端，构建前后端，执行测试，自动分配本机端口并创建一次性 PostgreSQL。数据库使用合成学生、图片和模型；退出时清理本次数据库和服务，不连接开发/生产数据库。Chrome 自动识别 macOS/Linux 常见位置，也可传 `CHROME_EXECUTABLE_PATH`。

仅重跑已准备好的某一层：

```bash
node scripts/run-core-learning-tests.mjs backend
node scripts/run-core-learning-tests.mjs frontend
bash scripts/run-core-learning-browser.sh browser
```

日志和 JSON 结果保存在 `artifacts/core-learning/`（不提交 Git）。数据库单层运行需要先准备专用数据库，完整本地入口会自动完成这一步。缺少 Chrome、数据库或测试文件应修复环境，不能改成跳过。

## 核心回归矩阵与本地总 CI

主分支的 `scripts/local-ci.sh` 在安装依赖、生成 Prisma 和构建前端后调用核心入口的 `--prepared` 模式，避免重复安装和构建。核心回归任一失败会使本地总 CI 失败，不生成成功记录；相关合同测试验证这一行为。`--prepared` 仅复用已准备好的依赖/构建，不跳过测试。

| 模块 | 核心保护 |
| --- | --- |
| AI 教练与学习项目 | 创建、教材上下文、历史深链、项目切换、模型竞态、题卡作答、配置快照 |
| 错题本与四步对话 | 原图入库、学习地图、自然对话/变式、断流重试、刷新恢复、同请求不重复写入 |
| 共享身份、请求与模型适配器 | 身份切换后旧响应失效、角色 guard、真实本机 HTTP 流停止/首正文/截断、Nest 依赖注册 |
| 数据持久化 | 用户隔离、项目并发幂等、重读与版本冲突、真实浏览器到 Nest 到 PostgreSQL |

本地执行完整核心矩阵，不按文件路径省略跨模块回归。Actions 保留 `workflow_dispatch` 手动复核，没有 push/pull_request 自动触发，也不修改部署门禁。手动复核共用相同清单，后端 8 分钟、前端 10 分钟、数据库层 12 分钟预算。默认运行不调用付费模型。

## 测试层的真实边界

- `backend`：核心服务/协议、认证角色、模块依赖及真实本机上游 HTTP 流；上游均为假实现。
- `frontend`：交互逻辑、身份切换、请求和路由合同。一部分遗留用例仍是源码约束，不能单独当作行为验收。
- `browser`：构建后的 Vue 页面，使用受控 HTTP 响应验证 AI 教练、项目、错题题卡和统计 UI。这层不是前后端集成。
- `postgres`：真实 Prisma/项目与会话处理器，验证用户隔离、配置快照、并发幂等、重读和版本冲突。
- `browser-postgres`：构建后的 Vue → 真实 Nest 错题控制器 → 真实服务/模型适配器 → PostgreSQL；不拦截浏览器 API。验证上传原图、自动讲解、流中断、重试相同请求键、变式作答和刷新重读。模型和登录身份是合成夹具；生产 JWT 登录与真实模型质量不在本层证明范围。

现有学习项目 2 项源码测试和 4 项浏览器测试在本次 main 基线上已恢复通过，没有删除断言。会话 provider 冒烟夹具缺失新引入的 `TEACHING_INSTRUCTIONS`，补齐 provider 后继续验证 Nest 依赖解析。网关取消用例原先会把 45 秒超时误判成功；补传 `request.signal`，并要求收到首段后主动取消、5 秒内完成且上游连接关闭。所有核心用例固定最大并发 2，降低并行 TypeScript 编译对计时测试的干扰。

## 失败与证据

2026-10-25 经阿磊在 [#1082](https://github.com/qshanx/xiangyang/issues/1082#issuecomment-6396075104) 明确授权，`browser` 整组外层 watchdog 由18分钟调整为30分钟；其他 suite 的原外层上限和显式 `timeout` 覆盖不变。此次时限调整不修改单个用例的超时、断言、测试清单或并发；当前调度沿用下段 #877 的独立变更。计时合同回归见 [TEST-CI-BROWSER-WATCHDOG-001](../TESTS.md#test-ci-browser-watchdog-001)；完整浏览器结果仍须独立记录，不以合同单测替代。

2026-10-25 #877：受控HTTP `browser` 文件固定最多两个独立Node测试进程并行，每个文件保持自己的浏览器与HTTP夹具；`browser-postgres` 仍串行以保护数据库夹具。组件阶段继续串行，所有具名用例和各单例原时限不变；整组上限沿用上段 #1082 的30分钟。`core-learning-runner.spec.mjs` 实际启动独立子进程、临时HTTP和目录，验证重叠/最大并发、隔离及单项失败阻断；数据库调度使用排他临时资源，并故意注入错误并发验证会失败。这些调度夹具不是真实Chrome或PostgreSQL业务验收，完整浏览器结果仍由默认CI另记。

严格入口必须同时满足：进程正常退出、存在具名用例、全部通过、没有 skipped/todo/cancelled。即使没有 TAP 输出、只有空文件、语法错误或缺环境，也返回非零。入口自身包含故意失败、空文件与跳过等负向测试。另在临时源码副本中把身份 `isCurrent` 判断改为恒 true：新增的旧响应隔离测试失败，核心门禁返回非零；正式工作区未保留故障注入。

工作流在每层输出实际文件清单和计数，保留日志/JSON 7 天；浏览器失败额外保存截图和 HTML。依赖或构建提前失败时以对应 Actions 步骤日志为准，不会声称测试已运行。数据库集成用例位于单独子目录，由有环境的核心入口强制执行，不混入缺少数据库的前端单测入口。

#620、#621 目前是独立 PR；合并时需要把它们的会话/流模块行为用例及浏览器用例加入共享清单，保留各自新增的回归保护。不要只恢复旧工作流里的命令而漏掉共享清单。

本次遵照阿磊要求在本地运行；本地通过不代表 GitHub Actions 已运行，也不代表已部署或线上验收。

## 本地验证记录（2026-09-14）

在独立分支 `codex/619-core-regression-ci` 运行完整本地入口：后端 244、前端 63、受控 HTTP 浏览器 14、项目 PostgreSQL 1、真实 HTTP/浏览器/PostgreSQL 1，合计 323 项通过、0 跳过；前后端构建均通过。门禁自测与本地总 CI 合同测试另有 10 项通过。身份失效判断故意破坏的副本产生预期 1 项失败，返回非零。自动创建的数据库和测试服务退出时已清理。

未推送分支、未触发远端 CI；#619 保持打开，后续 PR/前两项分支合并后的联合验证单独记录。

已同步主分支 `06bad5f3` 的本地 CI 约定；对齐后以 `--prepared` 重跑核心全矩阵，保留前一轮完整安装与构建证据。核心专项通过不等于全仓本地 CI 已签发 SHA 证明。

三个分支已在独立本地集成分支完成联合回归，新增用例已纳入共享清单；详见 [联合回归记录](architecture-reviews/2026-09-14-coach-joint-regression.md)。该记录不表示原 PR 已合并到 main。
