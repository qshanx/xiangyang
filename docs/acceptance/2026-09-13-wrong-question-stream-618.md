# #618 错题流生命周期：本地验收

关联 #618。基线 main `f99da281`，分支 `codex/618-wrong-coach-stream`。

## 最终范围

最新主分支的学习地图与聊天已经共用 `conversation_send`，本次没有重建旧 map/stream 或 answer_preview 通路。新增内部 `wrong-question-stream` 模块，以 `run/cancel/dispose` 管理两个入口共用的传输生命周期：

- 105 秒总期限包含图片预备上传、连接建立、流正文和错误正文读取。
- 隐藏鉴权头、SSE 分包、计时器、AbortController 与 reader 的取消/释放。
- accepted/delta 只报告进度，done 返回完整结果；收到 done 即结束，不再依赖服务端 EOF。
- 中文 UTF-8、跨 chunk 的 CRLF 和多行 data 能正确组装；缺少完整 done、已知事件格式错误或服务端错误不会当作成功。
- 保留 HTTP/SSE 错误状态；身份变化、卸载及新操作取消旧操作，旧回调不再应用。

页面继续拥有 pending 命令、草稿、图片引用、快照应用和失败后服务端同步。load 回读也检查操作代次，防止取消前发出的恢复请求参与后续操作。保留原四步对话、稳定请求 ID、手动重试与后端事实归属；不改提示词、模型设置、数据库、普通教练传输或上传确认协议。

## 验证证据

- 改造前 CI 同款定向前端基线：49 项通过。
- 改造后 CI 同款定向测试、新模块测试及身份回归：82 项通过，0 失败/跳过。其中新模块 22 项覆盖正常/异常终态、逐字节 UTF-8 与 CRLF、首段前后挂起、图片预备阶段挂起、HTTP 错误正文挂起、取消与操作交错、身份失效、卸载和错误格式。
- 前端 `npm run build` 通过；保留既有 Sass/打包大小提示。
- 后端 `wrong-question-conversation.spec.ts`：20 项通过，验证既有对话命令与状态规则，后端源码未修改。
- 三个浏览器文件（ai-coach-flow、wrong-question-coach-entry、wrong-question-stream）：13 项通过、0 失败/跳过。
- 新增浏览器流用例使用本地真实 HTTP 流连接，故意在 done 后保持连接，确认客户端主动关闭；覆盖地图刷新不重复生成、409 草稿保留及命令重放、停止/重试、切换步骤刷新、超时无自动重试和退出关闭连接。
- 浏览器超时场景仅在测试中将 105 秒定时器加速至 300 毫秒；模块测试用模拟时钟核对真实 105 秒预算。
- `git diff --check` 通过。

现有 CI 已接入新模块和浏览器测试；其已有 wrong-question-* 路径规则覆盖新增文件。

## 实际影响与限制

调用方为 WrongQuestionCoach 的学习地图与聊天（包含原有图片预备上传）。普通 AI 教练及错题题卡浏览器回归通过，上传输入定向回归通过；未要求这些模块修改公共接口。

浏览器运行真实构建页面，但服务端快照和模型回答使用合成数据；后端契约测试使用测试替身。未执行真实模型、生产账号或真实数据库端到端验收，不宣称线上效果已验收。请求生命周期取消不撤销已保存的服务端事实，仍按现有控制命令和回读协议恢复。

本地日志：/tmp/618-baseline-unit.log、/tmp/618-core-unit.log、/tmp/618-stream-unit.log、/tmp/618-build.log、/tmp/618-browser.log、/tmp/618-backend-contract.log。
