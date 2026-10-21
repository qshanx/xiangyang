# 七上数学结构化 RAG：隔离 HTTP 入库证据

关联 #1074。此记录对应提交 `e40d1e0b267404b6a9d2a8e02c399ecc83868863`，在 `127.0.0.1` 的临时 PostgreSQL 数据库和真实 Nest HTTP 服务上执行；它不访问生产数据库，也不使用真实教材或用户数据。

执行时只选择 `grade7-math-structured-rag-http.postgres.integration.spec.ts`，测试先上传合成两页 PDF 的 ZIP 来源包，再向目标知识库提交 manifest、结构化教材包和题卡 JSON。原始执行输出见 [TAP](isolated-postgres-http.tap)，逐次运行的脱敏 HTTP/数据库读回见 [JSON](isolated-postgres-http-readback.redacted.json)。

证据表明：

- 来源归档与 verified-import 都返回 `201`；初始版本从 `building` 读回为 `document-version:1:1` 的 `ready`。同一成功包重放也返回 `201`，直接给出该 `ready` 版本和 `reused:true`，版本数量仍为 1；仅修订图形关系形成 `document-version:1:2` 后，重放首包仍返回 `document-version:1:1`、`reused:true`，current 保持为新的 `document-version:1:2`。
- 版本、目录和正文接口分别返回 `200`，正文来自 `version_blocks`，包含 5 条私有内容、2 个可检索 block 和 1 个 chunk；题卡答案键为 `null`，题卡内容不在 chunk 中。
- 已发布版本调用 legacy `PUT /knowledge-admin/documents/:id/content` 返回 `409`，`document_contents`、`document_blocks`、`knowledge_chunks` 三张旧表写入前后均为 `0`。
- 仅具全局查看权限但没有目标知识库 grant 的读取返回 `403`；未认证版本读取也返回 `403`。
- 仅修订图形裁剪的结构包生成 generation 2 的 `ready`，证明回执与 generation 共用修订身份；随后向量门禁失败保留 generation 3 为 `failed`，同一回执重试生成 generation 4 的 `ready`；产物落库后中断保留 generation 5 为 `failed(receipt_lease_expired)`，重试生成 generation 6 的 `ready`。

该证据验证版本化导入的本地接口、持久化、授权和恢复合同。它不代表 210 页 V17 教材包已写入生产、已生成生产向量、已由 AI 教练实际引用，或已获得人工内容核准。
