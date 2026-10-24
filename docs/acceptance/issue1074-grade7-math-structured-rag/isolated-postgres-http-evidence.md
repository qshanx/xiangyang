# 七上数学结构化 RAG：隔离 HTTP 入库证据

关联 #1074。原始运行发生在提交 `6b1e8d72738db98617d8465547e677f8ad308cc9`，在 `127.0.0.1` 的临时 PostgreSQL 数据库和真实 Nest HTTP 服务上执行；它不访问生产数据库，也不使用真实教材或用户数据。固定快照可通过 [源码指纹清单](source-snapshot-fingerprints.json) 逐项复算运行所依赖的服务和测试文件；任一 SHA-256 不一致即本记录失效，必须重跑。

执行时只选择 `grade7-math-structured-rag-http.postgres.integration.spec.ts`，测试先上传合成两页 PDF 的 ZIP 来源包，再向目标知识库提交 manifest、结构化教材包和题卡 JSON。原始执行输出见 [TAP](isolated-postgres-http.tap)，逐次运行的脱敏 HTTP/数据库读回见 [JSON](isolated-postgres-http-readback.redacted.json)。

证据表明：

- 来源归档与 verified-import 都返回 `201`；初始版本从 `building` 读回为 `document-version:1:1` 的 `ready`。同一成功包重放返回同一 ready 版本和 `reused:true`；只修订图形关系形成 generation 2 后，历史包仍读回 generation 1，且不会替换当前 generation 2。
- 版本、目录和正文接口分别返回 `200`。正文来自 `version_blocks`，包含 9 条私有内容、2 个可检索 block 和 1 个 chunk：正文块、AI 知识点、题卡以及 4 个 `TEXTBOOK_LESSON_MODULE` 都在同一版本。
- 读回 JSON 明确保存模块顺序 `knowledge`、`thinking_exchange`、`worked_example`、`practice`。知识点模块节点引用 `knowledge-point:1`，思考与练习模块节点引用 `question:1`；两者都保留图形 `figure:1` 与正文块 `source-block:1` 的来源关系。四个模块的 `ragEligible` 均为 `false`，chunk 只包含正文块和知识点，既没有题卡也没有模块。
- 题卡答案键为 `null`；已发布版本调用 legacy `PUT /knowledge-admin/documents/:id/content` 返回 `409`，三张旧表在调用前后均为 0。无知识库 grant 的全局查看者及未认证版本读取都返回 `403`。
- 向量门禁失败后保留失败 generation，回执重试生成新的 ready generation；产物落库后中断则保留 `receipt_lease_expired`，重试再生成 ready generation。完整版本号、回执和读回结构见 JSON。

该证据验证版本化导入的本地接口、持久化、模块索引、检索隔离、授权和恢复合同。它不代表 210 页 V17 教材包已写入生产、已生成生产向量、已由 AI 教练实际引用，或已获得人工内容核准。

## 证据适用性

实际 HTTP 用例、TAP 和 JSON 在上述固定提交执行。若提交中出现任何版本化导入实现或测试夹具变动，必须重新执行本用例并生成新的 TAP、读回 JSON 和源码指纹，不能沿用本证据。合并复核不依赖快照外的 Git 历史，而是按 [源码指纹清单](source-snapshot-fingerprints.json) 对固定快照中的实际文件复算 SHA-256。
