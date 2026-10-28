# #1109 框选单题快路径验收

关联 #1109，Spec：`docs/specs/2026-10-26-photo-page-agent.md` AC-11/12/13。基线 c62bf8cd2fc9dd8937c8a0061209729cf51e2009。最终修复的定向验证已通过；正式部分 CI 与独立审查由发布入口另行签证，此文件本身不构成发布证明。

## 版本及范围

显式选择框选单题，在原图上传过程中调整本地选框，上传与确认汇合后只建立一个 V2 候选并调用 recognize。题干先出，参考生成仍沿既有后台任务；正式收录须核对。整页默认、旧手动单题及学习/语音流程保留。不改变提供商、模型提示、后端 API、数据结构或 Agent 框架。

CEO 选择 HOLD_SCOPE，用户已授权评审后直接执行；方案已登记于 [Issue 评论](https://github.com/qshanx/xiangyang/issues/1109#issuecomment-6473571148)。外部 Claude review 因 custom_provider_requires_model 不可用，未发生外部模型调用；不得据此声称独立 CEO 通过。项目 Standards/Spec 审查另由正式入口执行。

## 已执行与历史失败

第一轮自动分流 partial：backend-student-learning、config、frontend-photo-study，入口退出 0；脏树没有签发提交证明。浏览器 325/325、零跳过，含语音；真实 HTTP/PostgreSQL 浏览器测试通过，390 garden/1440 smart-blue 各保存一个 V2 候选，区域与刷新后 ID 一致。原始输出在同名目录 first-browser.log、first-http-postgres.log。该轮早于结束采集回执恢复及原图复用修复，不能替代最终代码专项检查。

新增弱网测试在旧构建上明确复现“服务端已结束采集但丢回执，界面仍报错”的目标断言失败，原始结果 acquisition-response-loss-before.log。随后添加权威批次读回。排队中的新构建尚未完成时曾提前运行 8 个边界用例，6 过 2 败，保留 old-build-boundary-run.log；其中回执失败属于旧代码，账号用例则错误地使用两个均无法解析身份的占位 token。测试已改为不同 sub 的合成 JWT，单独通过；不删除原失败，不将其算成最新构建通过。

## 验收映射

- AC-11：真实 Vue 浏览器五宽 320/390/430/1024/1440；最小宽度实际指针缩框、键盘移动、1024 旋转；两主题由实际 HTTP/PG 页面覆盖。四方向坐标另有单测。需保留截图并检查遮挡和横向溢出。
- AC-12：明确暂停/释放上传，分别测试确认先到/上传先到；上传失败保留框、候选响应丢失原请求重试、结束采集响应丢失权威读回、双击、取消、不同身份后零候选/零识别。刷新不自动识别。
- AC-13：真实浏览器连接真实 Nest HTTP/隔离 PostgreSQL，持久化一个候选、区域精确回读、刷新同 ID、无自动收录、仅 recognize；上游模型为合成回复。新增 HTTP 断言检查刷新前不重新下载原图。

## 边界

受控 API 的耗时不能作为真实模型速度；真实 HTTP/PG 的模型回复仍是合成数据。此前生产同图 DeepSeek 证据沿 #1109 既有记录，本轮模型路径未改，不将其当作新 UI 线上验收。

语音浏览器包括录音、真实 multipart 到确定性接收器、转写回填、手动发送、取消/切阶段草稿保护；不是对生产 ASR 服务的重新验收。生产浏览器此前受工具限制，未绕过；线上 UI 待在可用通道验证。共享 staging 被其他任务占用，未接管，实际后端验收采用 CI 自有隔离 HTTP/PG 环境。生产 trace 全链路及整页渐进显示仍待后续，不关闭 Issue。

## 最终定向验证（2026-10-29）

最新构建通过（local-ci.sh --build frontend，非发布证明）。同一结束采集回执丢失测试在修复后通过，8/8 边界用例、0 失败/跳过；原图复用断言通过。坐标 4/4。原始输出 final-boundaries.log、coordinates.log，五宽 crop/review 截图在同名目录。核对了 390 与 1440 实图的标题对比、首屏操作、暗底选框与双端布局。源文件哈希见 source-sha256.json，便于与之后提交比较；首次 CI 的后端持久化证据保留，正式入口将再核对最新缓存/执行范围。

## 正式部分 CI 通过

受测提交 ea759d420c18596489b5020768104b67f1a82c4f，2026-10-29，入口 `bash scripts/local-ci.sh` 退出 0 并生成本地提交证明。范围 backend-student-learning/config/frontend-photo-study，基线 c62bf8cd，baselineVerified:false；未执行全量或其他业务验收。前端浏览器 328/328、0 失败、0 跳过；真实 HTTP/PG 通过，包含新增的原图零重复下载断言。语音确定性接收器的保护场景均在该浏览器组实际执行。

最新原始输出见 [final-ci-results.md](single-fast-path-20261029/final-ci-results.md)，包含计划、阶段汇总、浏览器完整日志及真实 HTTP/PG 完整日志。该证据提交仅增加验收文件，不改受测生产代码。1440 的两张截图更新为本轮真实 HTTP/PG 的 smart-blue 页面（纯白合成输入图）；320/390/430/1024 截图来自受控网络、真实 Vue 的手写题测试图。两类输入均为明确合成样本，不代表真实模型效果。
