# #1082 / #1109 本轮验证证据

此目录不含学生作答、原图或访问凭据。完整真实试卷识别记录保存在本机私有临时目录，不进入 Git；下文明确区分真实模型、受控模型和浏览器回放。

## 真实模型：自然画图和错误反馈

使用官方 DeepSeek Flash、合成题“请画直角三角形 ABC：角 C 为直角，AC=4，BC=6，标出顶点、直角和已知边长。”，用户请求未提工具名。只用当前 Agent 提示词及 Runner，独立非流式适配器调用真实 Provider，模拟执行保存回执，不连接真实会话数据库。模型自然调用展示工具并完成，图中 A/B/C/4/6 各一次且包含直角；随后向同一 Runner 注入无效直角，由真实模型读到错误后修正，最终只有一个有效图。原始脱敏结果：[自然请求与修正](diagram-natural-real-model.json)及[合成提问、具体错误反馈和结果](diagram-with-feedback.json)。这不是实际生产会话或真实数据库验收，也不保证其他题正确。

较早的[指定工具样本](diagram-real-model.json)由真实模型完成，学生请求明确写了工具名，不能作为自然请求的证据；[浏览器截图](diagram-render.png)是该样本经合成 API 回放，不是生产浏览器。最初自然请求三次直连因 `UND_ERR_CONNECT_TIMEOUT` 失败；只读 HTTP 连通后发现 Node 未使用现有代理，使用 Node 的 `--use-env-proxy` 后上述样本完成。没有修改模型凭据。

## 整页真实模型样本

`274a970b` 的隔离 PostgreSQL 与实际整页 Agent 对用户先前授权的十题原图进行了真实模型测试。原始私有文件 `f3a716e1-12a5-4ac4-9c48-e9b36b86ca08.json` 的 SHA-256 为 `382271a22646c93cf0e244ab61aa773b84ae0fa7331a927524ec74474df32479`；[脱敏候选结果](photo-real-redacted.json)保留十个题号、题干哈希、待核对状态及重新读取相等性，不包含作答。重读前后各十条，没有自动收录；数学正确性和全部真实题面仍需人工对照。前端回放在本地浏览器使用合成 API，不能称端到端真实模型页面。

整页校验收窄后，自动审批最初拒绝再次发送可能含学生作答的原图。2026-10-30 阿磊明确授权记录 283 的原图发送 DeepSeek 后，从生产只读获取该图，SHA-256 为 `6d029e150fc0c466e7396c36590a9fbf8085a6dfdf71508d0f186d335c3d5744`，与此前样本不同。当前代码 `2cd0b08e` 以该图在隔离 PostgreSQL 和官方 DeepSeek Flash 生成十条不同待核对候选，刷新读回一致；题干逐项与原记录对照，第十题的“又”仅表示原有带分数。首次能力探测因直接连接失败，使用本机既有代理后通过；私有原始回执及学生作答不进入 Git，[脱敏结果](photo-283-redacted.json)保存精确图像哈希、原始回执哈希及题干哈希。此为隔离服务验证，生产页面与原记录尚待发布后验收。

[十道算式逐项对照](photo-283-question-comparison.json)保留截图中公开的题目算式和模型题面，省略学生作答、解析及身份；十条均逐项匹配。第 10 题将原题带分数中的空格写作“又”，保持同一数值。

共享条件反例以同一测试文件在旧代码 `6cd3ab6f` 上失败，目标断言实际报 `combined_questions`；修复代码通过。[修复前原始 TAP](shared-before.tap)、[修复后原始 TAP](shared-after.tap)。其余旧缺陷的同例旧版本对照未全部运行，不能用编译错误或摘要冒充旧版红例。

## 本地检查

- `94c702fc` 的部分 CI 原始日志 `.runtime/local-ci/20261030-181110-11641/`：backend、config、frontend、browser、core-learning-browser-postgres 均通过。`6cd3ab6f` 仅添加初版合同，docs CI `.runtime/local-ci/20261030-190257-14193/` 通过；以上不代表后续代码版本的正式 CI。
- 当前修复的受控模型、真实 Vue/Nest/隔离 PostgreSQL 回归日志 `.runtime/local-ci/20261030-191524-39801/core-learning-browser-postgres.log`：2/2 加 1/1 通过，其中 `old question: actual browser -> original image -> Agent -> review -> reload, original answer and coaching JSON retained`。旧记录辅导 JSON 为合成历史，模型响应受控；它不是生产记录或真实模型结果。
- [真实数据库双 owner 原始 TAP](coach-agent-backend.tap)：两条真实 PostgreSQL owner 路径均先拒绝无效几何、向模型反馈，再保存且刷新读回唯一修正图；模型为合成替身。日志来自 `.runtime/local-ci/20261030-193115-81325/coach-agent-backend.log`。旧记录端到端的[原始 TAP](old-record-browser-postgres.tap)同样只使用合成用户及受控模型。
- [旧图页面回放 TAP](geometry-legacy.browser.tap)在实际教练页面发送几何图、刷新重读并比较图片来源，包含 390 和 1440 宽度；API 为受控数据。[几何兼容 TAP](geometry-compat.tap)包含图形失败时前后文字仍可读、旧图混排和截断提示；对应 `frontend/test/geometry-diagram.spec.mjs` 与 `frontend/test/geometry-chat.browser.integration.spec.mjs`，测试只使用合成题。
- [本地 Chrome 原始 TAP](old-record-identity.browser.tap)：旧记录测试在 320/390/430/1024/1440 宽度通过，430 宽下原图请求暂停后退出身份，再释放响应，无新增批次或上传。真实 ASR 不在本次证据内。
- 旧记录入口截图使用合成题和受控 API，覆盖 [320](wrongbook-split-garden-320.png)、[390](wrongbook-split-garden-390.png)、[430](wrongbook-split-garden-430.png)、[1024](wrongbook-split-garden-1024.png)、[1440](wrongbook-split-garden-1440.png)，以及 smart-blue 的 [390](wrongbook-split-smart-blue-390.png) 和 [1440](wrongbook-split-smart-blue-1440.png)。截图来自 `d7aa9c98` 后的前端受控测试，`WrongBook.vue` 的 Git blob `95bf674a3cb17981a08f52a87b5d1899ef5d2953` 与 `2cd0b08e` 一致。

### 与当前源码的绑定

上述新增实际检查时的代码与 `2cd0b08e` 内容一致。可按 Git blob 逐项核验：`photo-agent-tools.ts` 为 `e4c2776f2c13a6a108ddd89386f8781a9a82fc90`，`photo-agent-contract.spec.ts` 为 `964c938a79781c8942b69c1ac464a5c3eee3d880`；双 owner 测试 `coach-agent.postgres.integration.spec.ts` 为 `9df2e5f5d0e60dea476836fdb4ddadd476cce77e`；旧记录 HTTP/浏览器测试 `photo-page-agent.browser.postgres.integration.spec.ts` 为 `2cc5be6f7522a55206c928255f3cb2c47148aab9`，身份切换测试 `wrongbook-notebooks.browser.integration.spec.mjs` 为 `674142aa0aec9bfe19db8f24c1fe3827089c6b46`。模型工具 `coach-agent-runner.ts` 为 `c9a7dc96f1795d0c06d4141dcb2d3e62af4436a2`，`coach-agent-tools.ts` 为 `965b6eadcbfaef0c0067b5a4a2b374fe098cc371`，`geometryDiagram.ts` 为 `ab61b91b3fb24311328ad95aa3b02d106acb3a8e`。这些指纹用于关联测试时的源码，不能代替精确最终提交的 CI 或生产验收。

补测几何兼容时，`geometry-diagram.spec.mjs` Git blob 为 `c071b22486155d6b56d5c32fca2ed330fd4dea22`，`geometry-chat.browser.integration.spec.mjs` 为 `6b9350f3300674fcd0389dde9a959d067c7acae2`，`richMarkdown.ts` 为 `c9c70d101f56d48bcef6d7f92a8d5d56afc0ad12`，前端 `geometryDiagram.ts` 为 `aad2cca74d05b915a7b484cb01ff286f4477b8c0`；浏览器回放使用 `7441ded0` 的构建，相关前端业务源码未变。

## 未完成

本次修改未合并部署，生产旧记录尚未整理。PR 审查、最终提交的完整部分 CI、生产真实模型与旧记录验收均须另记结果；健康检查不能替代上述业务路径。原始截图中的画图失败内容不可得，不将它推断成已复现的精确原因。
