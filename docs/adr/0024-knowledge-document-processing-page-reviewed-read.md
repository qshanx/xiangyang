# ADR-0024：教材处理由可恢复后台任务承接

状态：accepted
接受范围：阶段一；原子版本发布的限制与后续试运行条件保留如下。
日期：2026-09-03

本文记录页审教材的单册读侧例外及其回滚条件。后台任务通用规则见 [ADR-0025](./0025-knowledge-document-processing-is-durable.md)。

## 背景

教材 OCR、结构化分块和向量化的耗时、失败模式与浏览器请求不同。把它们留在知识库管理 HTTP 请求中，会让管理员页面成为执行器；页面关闭、超时或 Nest 重启都可能留下难以判断的处理中状态。相同教材文件被重复上传时，也不应重复消耗 OCR 或模型额度。

## 决策

`KnowledgeDocumentProcessingService` 是后台处理 owner。知识库后台对普通上传、ZIP 上传、预览确认，以及单文档重解析、OCR、重新向量化，只写入 `KnowledgeDocumentProcessingJob` 回执并返回 `202 Accepted`（上传/确认返回同等的受理回执）。worker 以数据库租约领取任务、延长租约、最多重试三次，并把 `queued → recognizing → validating → quality_review → embedding → retrieval_validation → published` 或失败状态写回任务记录。

任务键按文档、源 SHA-256 与策略幂等；同知识库、同源哈希、同策略的 source-owning 任务由唯一 `source_run_key` 限制，后续副本只得到可审计的 `deduplicated` 回执，不再次执行 OCR 或向量化。失败的同键任务可被显式重试。任务记录不得保存教材正文、OCR 原文或向量。

阶段一质量门禁为已有 Parser/OCR 的确定性质量状态、非零 chunk 与“目标 embedding 模型/维度的向量数等于 chunk 数”。OCR 与 embedding 仍只使用项目既有配置能力，不新增业务侧模型密钥或外部直连。

## 明确不在本决策中完成的事

当前 legacy Parser/OCR 仍直接写 `KnowledgeDocument` 及其旧产物表。因此阶段一的 `published` 是“处理任务已通过完整性检查”，**不是** immutable generation 的原子可见性切换；不得据此宣称教材版本已原子发布。

版本化试运行（B2）现通过 `versioned` 任务受理：只允许 `DOCUMENT_VERSION_PILOT_DOCUMENT_IDS` 精确声明的两份既有文档。它从已登记的 legacy 源文件安全复制到 staging，在私有 generation 中执行 OCR/解析、结构切片、经 `ChatCompletionPort` 的 Gateway 语义复核、目标模型/维度向量、锚点检索验收；任一失败都会把 generation 标为 failed，旧 ready 指针不动。`DocumentVersionQualityReview` 只保存稳定 block/page 引用、模型与判定，不复制教材正文。向量 generation 可在 document generation 为 building 时完成，但 `promoteDocument` 同时要求 approved review 和 ready retrieval pointer，随后才原子移动 document ready pointer。

版本读侧默认关闭；`DOCUMENT_VERSION_RETRIEVAL_READ=enabled` 时，已拥有 ready pointer 的文档才由 RAG 主检索、全文读取、关键词与章节定位读取私有 version chunk/vector。例外是八年级上册数学鲁教版（五·四学制）的页级审核 PDF：仅当 ready pointer 的 `parserVersion` 为 `codex-page-reviewed-textbook/v1`，其 version source SHA、legacy root SHA 均等于已核准原 PDF SHA-256 `aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7` 时，自动只对该文档切换；其他文档继续读 legacy 表，无需修改生产 `.env`。部署旧代码或该版本未 ready 时，仍读 legacy。显式 `DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS` 仅作为其他文档的受控逐文档开关。该固定 SHA 例外不会因关闭全局开关或清空逐文档配置而停用；若需回退此文档，须恢复不含该例外的旧二进制（或发布移除该映射的代码），候选、审计、旧文档和 legacy 索引都保留。

## 兼容与回滚

迁移新增 `knowledge_document_processing_jobs` 与 `document_version_quality_reviews`，不重写旧资料。回滚先停止领取新任务、关闭 `DOCUMENT_VERSION_RETRIEVAL_READ` 并恢复旧二进制；已有任务/候选/文档/向量不删除。表保留用于审计和恢复判断，禁止通过删除表“回滚”。

## 验证

- 幂等完成回执不再次触发 OCR；
- 同源副本获得去重回执；
- 失败任务重置后可重新进入队列；
- Prisma schema validate、后端构建与相关 Node 测试通过。
- Gateway 不可用、低置信度复核、模型/维度/哈希不一致或锚点检索未命中时，ready pointer 不移动；已切换读侧可通过开关回退到 legacy。
