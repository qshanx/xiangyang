---
name: textbook-rag-ingestion
description: 将本地中小学教材 PDF 逐页识别、按章节整理为可追溯 RAG 分块，并在已认证的向阳知识库中完成安全入库。
---

# 教材 RAG 入库

1. 只读记录教材 SHA-256、页数、年级、学科、册次与版本；页级 OCR 必须覆盖连续物理页 `1..N`。
2. 数学按章/节/例题/习题，英语按 Unit/Section/阅读/语法整理。每个分块保留章节路径、页码和原书 SHA-256；无法确认图示或公式不虚构语义。
3. 使用本地 Codex/GPT 完成复核：数学重点复核公式、图形、例题、习题；英语重点复核单词、对话、阅读和语法。未通过的页不得标记 approved。
4. 运行 `backend/scripts/build-verified-textbook-manifest.ts` 从 OCR 与已审核章节 JSONL 生成清单。默认状态为 `pending`；仅完整复核后可提供 `review.status: "approved"`。
5. 认证目标知识库和权限后，将原 PDF 与 approved manifest 一起提交 `POST /api/knowledge-admin/:kbId/documents/verified-import`。接口校验 SHA/页数/范围并复用服务端版本化编译、质量审查、目标嵌入模型、向量化和原子发布；不接收客户端向量或自由 chunk。
6. 通过首/中/尾章节和无关题检索验收后才报告发布。目标 KB、嵌入模型、维度与生产凭据必须实时查询，不猜测历史值。
