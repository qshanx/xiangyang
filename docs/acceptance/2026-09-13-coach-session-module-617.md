# #617 AI 教练会话模块：本地实现与验证

关联 #617。初始基线 `4cd7433c`，提交前已同步到 `origin/main 13d817ea`；分支 `codex/617-coach-session-module`。

## 最终改动

`frontend/src/modules/coach-session.ts` 收拢会话列表、选中会话/模型、历史消息和加载状态，以及列表刷新、模型变更、历史读取的并发协调。页面调用 `refresh/open/selectModel/reset`，卸载时 `dispose`；HTTP 适配只提供列表、历史和模型更新三个既有能力。

列表序号、选择版本、模型写入版本及登录 epoch 留在模块内部。进入项目草稿、当前会话身份变化、登录切换或卸载使旧读取失效。旧历史失败不会把新会话置为失败；模型更新失败保留原选择。页面保留路由、草稿、教材展示、现有创建/删除及流式消息编排；这些路径沿用模块的响应式状态，当前 ID 的同步监听保证既有创建/删除也使旧读取失效。

没有新增后端接口、数据库变更、模型参数或教学规则；没有实施 #618 的流式重构。CI 只补充新模块的路径触发条件，其余 CI 治理由 #619 承接。

## 受影响调用方

- AiTeacher：历史恢复、模型选择、项目草稿切换。
- 既有 student 请求：仍调用 GET chat-sessions、GET :id/messages 和 PUT :id/model；模型请求体仍为 `{ modelId }`。
- 学习项目：保留创建时 project ID/version/kbIds 和刷新 session 查询参数。
- 登录模块：复用既有 epoch 订阅，不修改登录协议。
- 错题本：未改实现；执行已有浏览器入口回归。

## 验证结果

- 前端 `npm run build` 通过（类型检查与 Vite 构建）；存在既有 Sass 弃用/打包大小提示。
- CI 同款定向前端测试加 auth-active-role-session：69 项通过、0 失败、0 跳过。
- coach-model-selection-race 中的 13 项直接通过模块行为验证，不再 AST 抽取页面函数。
- 最新 CI 三个浏览器文件共 13 项通过、0 失败、0 跳过：ai-coach-flow、ai-call-statistics、wrong-question-coach-entry。涵盖题卡历史答案、知识点入口、A/B 乱序与教材隔离、模型失败重试、项目草稿恢复/创建/刷新、错题入口与统计展示。
- `git diff --check` 通过。

浏览器运行真实构建页面，HTTP 使用合成响应，未调用真实模型、数据库或生产账号；这是前端交互与请求契约验证，不是后端完整集成或线上验收。

## 基线已有问题

未修改的 4cd7433c 也运行了扩展检查：

- student-learning-projects.spec.mjs：2 项失败，断言的 `route.query.chatSession` 和 `operation.signal.removeEventListener('abort', cancelReader)` 不存在于基线源码。本次只移除了已迁移为行为测试的 sessionSwitchRun 源码断言，其他失败没有隐藏。
- learning-project-layout.browser.integration.spec.mjs：4 项在独立基线预览和修改后预览均失败，分别找不到 coach-desktop-return、chat-header 内 new-chat-btn、create-project-button、project-session-count。

这六项应由 #619 核对预期产品行为与测试版本；不在本次会话模块重构中顺带重做布局，也不将失败加入白名单。项目关键功能通过新行为回归单独验证。

最终本地日志：/tmp/617-final-core-unit.log、/tmp/617-final-browser.log、/tmp/617-final-build.log。基线对照：/tmp/617-baseline-browser.log、/tmp/617-baseline.log；最终静态项目测试仍是相同 2 项失败（/tmp/617-final-project-source.log）。

尚未推送、合并或部署；GitHub CI 尚未验证该分支提交。
