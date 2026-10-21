# 七上数学结构化 RAG：隔离 HTTP 入库证据

关联 #1074。原始运行发生在提交 `8a91d15fc095f9f8adac1567be3f8ee3c22e52c0`，在 `127.0.0.1` 的临时 PostgreSQL 数据库和真实 Nest HTTP 服务上执行；它不访问生产数据库，也不使用真实教材或用户数据。固定快照可通过 [源码指纹清单](source-snapshot-fingerprints.json) 逐项复算运行所依赖的服务和测试文件；任一 SHA-256 不一致即本记录失效，必须重跑。

执行时只选择 `grade7-math-structured-rag-http.postgres.integration.spec.ts`，测试先上传合成两页 PDF 的 ZIP 来源包，再向目标知识库提交 manifest、结构化教材包和题卡 JSON。原始执行输出见 [TAP](isolated-postgres-http.tap)，逐次运行的脱敏 HTTP/数据库读回见 [JSON](isolated-postgres-http-readback.redacted.json)。

证据表明：

- 来源归档与 verified-import 都返回 `201`；初始版本从 `building` 读回为 `document-version:1:1` 的 `ready`。同一成功包重放也返回 `201`，直接给出该 `ready` 版本和 `reused:true`，版本数量仍为 1；仅修订图形关系形成 `document-version:1:2` 后，重放首包仍返回 `document-version:1:1`、`reused:true`，current 保持为新的 `document-version:1:2`。
- 版本、目录和正文接口分别返回 `200`，正文来自 `version_blocks`，包含 5 条私有内容、2 个可检索 block 和 1 个 chunk；题卡答案键为 `null`，题卡内容不在 chunk 中。读回 JSON 逐条保留了每个 `contentRef`、`blockRef` 和 `chunkRef`：原文块 `source-block:1`、AI 知识点 `knowledge-point:1`、图形 `figure:1` 都在同一版本中关联；题卡 `question:1` 仍关联其原文块和图形，但没有进入 chunk 的 `questionRefs`。
- 已发布版本调用 legacy `PUT /knowledge-admin/documents/:id/content` 返回 `409`，`document_contents`、`document_blocks`、`knowledge_chunks` 三张旧表写入前后均为 `0`。
- 仅具全局查看权限但没有目标知识库 grant 的读取返回 `403`；未认证版本读取也返回 `403`。
- 仅修订图形裁剪的结构包生成 generation 2 的 `ready`，证明回执与 generation 共用修订身份；随后向量门禁失败保留 generation 3 为 `failed`，同一回执重试生成 generation 4 的 `ready`；产物落库后中断保留 generation 5 为 `failed(receipt_lease_expired)`，重试生成 generation 6 的 `ready`。

该证据验证版本化导入的本地接口、持久化、授权和恢复合同。它不代表 210 页 V17 教材包已写入生产、已生成生产向量、已由 AI 教练实际引用，或已获得人工内容核准。

## 证据适用性

实际 HTTP 用例、TAP 和 JSON 在上述固定提交执行。后续只允许在 `docs/acceptance/issue1074-grade7-math-structured-rag/` 增补该次运行的说明；若提交中出现任何版本化导入实现或测试夹具变动，必须重新执行本用例并生成新的 TAP、读回 JSON 和源码指纹，不能沿用本证据。合并复核不依赖快照外的 Git 历史，而是按 [源码指纹清单](source-snapshot-fingerprints.json) 对固定快照中的实际文件复算 SHA-256。
