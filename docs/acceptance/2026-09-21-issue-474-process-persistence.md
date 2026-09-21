# #474 普通 AI 教练过程保存

验收合同：[2026-09-21 阿磊确认](https://github.com/qshanx/xiangyang/issues/474#issuecomment-5762022483)。初始基线 `262b4b8d`；提交前已同步远端 main `80ac6d1a`，交付止于 PR，不合并、不部署、不关闭 Issue。

## 运行路径与状态归属

现有学生 AI 教练普通对话 `POST /student/chat-sessions/:id/messages/stream` → LearningUnit → LegacyTutorLearningUnit → StudentService。复用 `ChatMessage`、会话锁、成功提交事务、TutorAnswerIdentity 和 LearningEvidence；没有新增存储框架或第二份消息数据。正式任务 / learningMode / contentScope 路径保留原有 owner 和持久流语义。

| 情形 | 持久化与页面语义 |
| --- | --- |
| 发问 | 在模型/指令选择前保存用户原话、附件及空助手过程记录；先验证本人活动会话和知识库快照。 |
| 增量 | 每个上游文本块更新同一助手消息，提交成功后才向浏览器发 delta。没有节流窗口；开销为每块一次数据库写入。 |
| 正常完成 | 在原成功事务内更新同一助手记录为完整内容，清除过程标记，创建成功身份与 `tutor_answered` 事实。普通回答不写掌握、课程或任务完成。 |
| 首段前失败 | 保留用户输入及无正文的失败过程，`process_failed`；系统错误不冒充模型正文。 |
| 半途失败 | 保留已提交正文并标为 `process_failed`，不写成功身份或学习回答事实。 |
| 停止 / 客户端断开 | 沿现有 AbortSignal 关闭模型连接，过程标为 `process_stopped`。HTTP close 无法区分主动停止和断网，二者统一表示本次回复已停止。 |
| 进程突然退出 | 最后已提交正文及 `process_pending` 留存。刷新显示“回答未完成”，不会永久显示仍在生成，也不会自动重发。没有后台续写或自动补全。未送达业务服务或数据库尚未提交的上游内容无法保证恢复。 |
| 保存与取消交错 | 生成完毕并进入成功事务后按该事务提交结果决定完成；finally 只更新仍为 pending 的记录，不能把已完成记录降级。 |
| 重复提交 | 学生输入行的 `(sessionId, requestKey)` 唯一；会话锁串行分配序号。已成功操作沿原事实回放；已保存未完成操作拒绝再次生成，刷新查看。不同内容复用同键拒绝。 |
| 显式重试 | 现有重新提问/编辑重发产生新操作键，保留上一对失败过程，新增一对消息。 |
| 后续上下文 | 只纳入完整助手消息；失败/停止/pending 助手正文均排除，学生原话继续保留。正在处理的当前输入排除出历史，避免与本次 question 重复。 |

当前普通链路只输出 text_delta / completed，无工具调用事件流；附件解析、检索仍由既有模块负责，本次不新增工具协议、不保存内部模型指令、凭据或原始异常。历史恢复沿现有授权投影，新增 requestKey/hash 不进入学生消息投影。页面失败时若尚未拿到服务器消息身份，只提示刷新确认保存结果，避免把本地失败误称为已保存。

## 兼容、迁移与回滚

`20260921180000_chat_process` 只为 chat_messages 新增可空 request_key/request_hash 和会话内唯一索引；旧消息均为 null，旧成功读取兼容。助手过程状态复用现有 contentType 字段：process_pending / process_failed / process_stopped；完整回复仍为 null。

先迁移再部署代码；不删除任何历史。数据库回滚保留可空列、索引及过程数据。应用回滚必须保留过程状态展示及上下文过滤补丁：直接退回完全不识别 process_* 的旧版本会把未完成正文当成完整答案，因此不能如此回滚。本次没有执行生产迁移。

## 可复现验证

- `bash backend/scripts/test-chat-process-postgres.sh --browser`：通过。临时独立 PostgreSQL、真实增量 migration、合成用户、生产 StudentController / StudentService / LearningUnit / 消息投影 / LlmService / Ollama HTTP 适配器、本机可控模型，以及真实 Vite 页面 + Chrome。认证及无关导航接口为合成夹具，无 API 拦截替换聊天接口。
- 覆盖正常完成、并发同键只生成一次、成功重复键回放、首段前失败、半段失败、失败键重复不生成、显式重试、停止传到底层 HTTP、数据库过程状态/成功事实计数、越权 404、上下文排除未完成、成功提交后取消不降级、成功保存事务故障回滚后仍保留过程。
- 真实子进程首段落库后 SIGKILL，数据库保留 pending 正文，浏览器打开/刷新显示未完成且不自动重发。浏览器打开已停止会话，读取已保存正文与状态；再次发问并停止，刷新恢复两次停止记录；显式重试正常完成，再刷新恢复完整结尾。截图保留于本轮执行附件；不作为线上证据。
- 聊天定向测试 `student-plain-chat` / `tutor-compatibility` / `conversation-stream-lifecycle`：40/40 通过；扩大检查发现的旧事务/网关夹具已更新，对应 7/7 复测通过。
- 后端 TypeScript、前端 vue-tsc：通过。前端单元检查 487 通过、101 按入口跳过；前端构建通过。三条失败浏览器用例复测 3/3 通过（其中两条修订状态文案断言，连接恢复计数无代码改动后复测通过）。正式 CI 执行结果在最终 Issue / PR 中补充。

边界：尚未做生产验收；不是全部 #474 架构清单完成。硬退出验收强杀独立生成进程，未验证整机断电或数据库本身故障恢复。真实模型质量、真实学生数据、正式学习任务全路径不在此次本地夹具范围。
