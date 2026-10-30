# #1082 / #1109 本轮验证证据

此目录不含学生作答、原图或访问凭据。完整真实试卷识别记录保存在本机私有临时目录，不进入 Git；下文明确区分真实模型、受控模型和浏览器回放。

## 真实模型：自然画图和错误反馈

使用官方 DeepSeek Flash、合成题“请画直角三角形 ABC：角 C 为直角，AC=4，BC=6，标出顶点、直角和已知边长。”，用户请求未提工具名。只用当前 Agent 提示词及 Runner，独立非流式适配器调用真实 Provider，模拟执行保存回执，不连接真实会话数据库。模型自然调用展示工具并完成，图中 A/B/C/4/6 各一次且包含直角；随后向同一 Runner 注入无效直角，由真实模型读到错误后修正，最终只有一个有效图。原始脱敏结果：[自然请求与修正](diagram-natural-real-model.json)。这不是实际生产会话或真实数据库验收，也不保证其他题正确。

较早的[指定工具样本](diagram-real-model.json)由真实模型完成，学生请求明确写了工具名，不能作为自然请求的证据；[浏览器截图](diagram-render.png)是该样本经合成 API 回放，不是生产浏览器。最初自然请求三次直连因 `UND_ERR_CONNECT_TIMEOUT` 失败；只读 HTTP 连通后发现 Node 未使用现有代理，使用 Node 的 `--use-env-proxy` 后上述样本完成。没有修改模型凭据。

## 整页真实模型样本

`274a970b` 的隔离 PostgreSQL 与实际整页 Agent 对用户先前授权的十题原图进行了真实模型测试。原始私有文件 `f3a716e1-12a5-4ac4-9c48-e9b36b86ca08.json` 的 SHA-256 为 `382271a22646c93cf0e244ab61aa773b84ae0fa7331a927524ec74474df32479`；[脱敏候选结果](photo-real-redacted.json)保留十个题号、题干哈希、待核对状态及重新读取相等性，不包含作答。重读前后各十条，没有自动收录；数学正确性和全部真实题面仍需人工对照。前端回放在本地浏览器使用合成 API，不能称端到端真实模型页面。

之后整页校验被收窄以保护共同条件，这个真实原图样本未在新校验下重新发送：自动审批因原图可能含学生作答、未确认向 DeepSeek 发送该具体图片而拒绝。旧结果不能冒充最新代码上的真实模型结果；实际生产路径待获准后验证。共享条件反例在修复前同一测试报 `combined_questions`、修复后通过；其余旧缺陷的同例旧版本对照未全部运行，不能用编译错误或摘要冒充旧版红例。

## 本地检查

- `94c702fc` 的部分 CI 原始日志 `.runtime/local-ci/20261030-181110-11641/`：backend、config、frontend、browser、core-learning-browser-postgres 均通过。`6cd3ab6f` 仅添加初版合同，docs CI `.runtime/local-ci/20261030-190257-14193/` 通过；以上不代表后续代码版本的正式 CI。
- 当前修复的受控模型、真实 Vue/Nest/隔离 PostgreSQL 回归日志 `.runtime/local-ci/20261030-191524-39801/core-learning-browser-postgres.log`：2/2 加 1/1 通过，其中 `old question: actual browser -> original image -> Agent -> review -> reload, original answer and coaching JSON retained`。旧记录辅导 JSON 为合成历史，模型响应受控；它不是生产记录或真实模型结果。
- [真实数据库双 owner 原始 TAP](coach-agent-backend.tap)：两条真实 PostgreSQL owner 路径均先拒绝无效几何、向模型反馈，再保存且刷新读回唯一修正图；模型为合成替身。日志来自 `.runtime/local-ci/20261030-193115-81325/coach-agent-backend.log`。旧记录端到端的[原始 TAP](old-record-browser-postgres.tap)同样只使用合成用户及受控模型。
- [本地 Chrome 原始 TAP](old-record-identity.browser.tap)：旧记录测试在 320/390/430/1024/1440 宽度通过，430 宽下原图请求暂停后退出身份，再释放响应，无新增批次或上传。真实 ASR 不在本次证据内。

## 未完成

本次修改未合并部署，生产旧记录尚未整理。PR 审查、最终提交的完整部分 CI、生产真实模型与旧记录验收均须另记结果；健康检查不能替代上述业务路径。原始截图中的画图失败内容不可得，不将它推断成已复现的精确原因。
