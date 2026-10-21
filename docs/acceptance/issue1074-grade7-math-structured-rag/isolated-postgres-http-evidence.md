# 七上数学结构化 RAG：隔离 HTTP 入库证据

关联 #1074。此记录对应提交 `00fb01acdf54f1b560df3e9b8baa5da00a799b0e`，在 `127.0.0.1` 的临时 PostgreSQL 数据库和真实 Nest HTTP 服务上执行；它不访问生产数据库，也不使用真实教材或用户数据。

执行时只选择 `grade7-math-structured-rag-http.postgres.integration.spec.ts`，测试先上传合成两页 PDF 的 ZIP 来源包，再向目标知识库提交 manifest、结构化教材包和题卡 JSON。原始执行输出见 [TAP](isolated-postgres-http.tap)，逐次运行的脱敏 HTTP/数据库读回见 [JSON](isolated-postgres-http-readback.redacted.json)。

证据表明：

- 来源归档与 verified-import 都返回 `201`；初始版本从 `building` 读回为 `document-version:1:1` 的 `ready`。
- 版本、目录和正文接口分别返回 `200`，正文来自 `version_blocks`，包含 5 条私有内容、2 个可检索 block 和 1 个 chunk；题卡答案键为 `null`，题卡内容不在 chunk 中。
- 仅具全局查看权限但没有目标知识库 grant 的读取返回 `403`；未认证版本读取也返回 `403`。
- 向量门禁失败保留 generation 2 为 `failed`，同一回执重试生成 generation 3 的 `ready`；产物落库后中断保留 generation 4 为 `failed(receipt_lease_expired)`，重试生成 generation 5 的 `ready`。

该证据验证版本化导入的本地接口、持久化、授权和恢复合同。它不代表 210 页 V17 教材包已写入生产、已生成生产向量、已由 AI 教练实际引用，或已获得人工内容核准。
