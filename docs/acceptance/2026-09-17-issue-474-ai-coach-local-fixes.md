# #474 AI 教练局部修复：本地验收记录

> 2026-09-21 修订：以下“失败/取消不保存半段、仅页面临时展示”的旧边界已由 #474 最新决定替代。普通流现在保存过程并明确未完成，只有成功事务写完成事实；当前规则与实际证据见 [过程保存验收](../acceptance/2026-09-21-issue-474-process-persistence.md)。历史验证记录保留原貌。


日期：2026-09-18
执行基线：`8c2f72c31a14d560424cc0b58e5660ccf442f454`（`origin/main`）
工作区：`codex/issue474-f1-f5-local`；开始时无其他未提交产品改动。

## 范围与处理结论

- F1：技术失败不再伪装为助手成功消息或学习回答事实；正常资料未匹配的业务说明仍可保存。
- F2：普通选库聊天无已固定 `instructionVersionId` 时不解析或进入配置教练；旧的已固定会话保持既有路径。
- F3：可选运行参数从 V1 流式请求经会话服务传到 `TeachingInstructions.resolve`、配置选择 ChatCompletionPort 和配置教练模型请求；取消不进入持久化状态。
- F4：配置教练历史与轻量上下文均只清理助手精确旧元数据尾注，学生“引用来源”等原话不改写，截断保留标记。
- F5：学生成功响应不再返回 `debug`；默认日志仅保留阶段、计数、延时与受控失败类别，不拼接原始异常文本。

## 实际修改

`StudentService`、`StudentChatSessionService`、`TeachingInstructions`/`PromptAdminService`、RAG/LLM 日志投影、定向测试、`ARCHITECTURE.md` 与 `PROJECT_LOG.md`。`conversation-context.ts` 的轻量 F4 覆盖已存在，本轮未改。

## 验证证据

```bash
cd backend
node --test --require ts-node/register \
  test/student-plain-chat.spec.ts test/conversation-context.spec.ts \
  test/student-chat-session-service.spec.ts
```

结果：34/34 通过。内存会话、消息、假模型与假 Gateway 覆盖普通失败不落库、短正常回答、普通选库不隐式切换、固定版本取消透传、取消前不选指令、流式中断不落库、原话保留及合成敏感标记不进入日志/响应。

`npx tsc --noEmit --pretty false` 已运行。本票相关的 `instructionVersionId` 类型错误不再出现；全仓仍因既有 MCP SDK 子路径、`zod` 与 MCP OAuth Prisma 生成类型缺失失败，未通过。未为规避该问题改依赖或生成真实环境配置。`git diff --check` 通过。

先前一次手动 CI 继承了工作树 Git 环境，污染了 Git 钩子夹具，结果不作为验收依据。随后在干净 Git 环境运行 `bash scripts/local-ci.sh`：全部阶段通过；backend 为 2,008 项测试、1,971 通过、0 失败、37 项按计划跳过。该运行未访问真实学生数据或模型密钥。

## A01—A16 覆盖边界

| 场景 | 状态 | 证据/限制 |
| --- | --- | --- |
| A01、A03、A07、A08、A13、A14 | 通过（定向夹具） | 上述 34 项测试。 |
| A02、A09、A10、A12 | 通过（定向夹具） | 失败、流中断、停止和选择前取消均不落库/不完成。 |
| A04—A06、A11、A15、A16 | 未执行 | 需隔离 PostgreSQL、真实 HTTP 组装、浏览器和正式任务夹具；本轮未读取真实学生数据或真实模型密钥。 |

未执行本地浏览器、隔离 PostgreSQL 或真实 HTTP 取消验收，因此本规格完整本地验收**未通过**；本记录只证明局部代码与确定性回归。

## 交付状态

代码未提交、未推送、未创建 PR、未部署、未改生产配置，Issue 未关闭。执行边界已追加到 [#474 评论](https://github.com/qshanx/xiangyang/issues/474#issuecomment-5723572242)。数据库无迁移；应用回退仅回退本次代码，历史聊天与学习事实不清理或回写。
