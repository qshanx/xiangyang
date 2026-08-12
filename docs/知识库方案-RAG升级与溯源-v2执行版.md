# 知识库 RAG 升级与可点击溯源（v2 执行版）

> 状态：执行中
> 教材源目录：`/Users/daoer/D 盘/PythonProject/电商/xiangyang-data`
> 本版依据对 v1 的独立代码核验修订，保留 v1 文档作为评审记录。

## 1. 交付目标

本次交付把学生端知识库问答闭环补齐：

1. 学生只能选择自己有权访问的知识库。
2. 回答只使用已完成、且模型和维度一致的语义向量索引。
3. 回答中的教材依据以 `sources[]` 独立字段持久化到历史消息。
4. 学生可点击来源卡：PDF 通过鉴权下载后跳到命中页，其他格式打开命中原文块。
5. 不向前端暴露服务器 `filePath`，来源接口再次校验知识库权限。

## 2. v1 评审后的关键改判

### 2.1 必须新增最小 schema

`ChatMessage` 目前没有来源字段。若只在本次 HTTP/SSE 响应返回 `sources[]`，刷新历史后引用会消失，不满足“回答有链接”的产品要求。因此新增：

```prisma
sources Json?
```

这是本次唯一业务 schema 变更。

### 2.2 向量迁移必须原子替换

当前 `KnowledgeEmbedding.chunkId @unique`，不能让一条 chunk 同时保留新旧两版向量；当前 `embedKnowledgeBase()` 又只处理 `embeddings: null`，无法迁移存量。执行策略调整为：

1. 整库状态置为 `embeddingStatus=1`；
2. 在数据库事务外分批计算全部新向量；
3. 所有新向量成功后，在一个事务内删除该 KB 旧向量并批量写入新向量；
4. 核对“可用 chunk 数 = 目标模型/维度的向量数”后才置 `embeddingStatus=2`；
5. 任一批失败则保留旧索引，状态置 `3`，不做 bigram 静默回退。

### 2.3 所有向量入口统一

不只 `rag/` 有 embedding 调用。解析、OCR、管理员重建、手工编辑后重建均必须统一调用 `EmbeddingService.embedDocument()` 或 `embedKnowledgeBase()`，删除各处重复的 bigram 实现，避免新旧模型重新混入。

### 2.4 页码以 DocumentBlock 为主

`KnowledgeChunk.metadata` 现状不保证有页码，`DocumentOutline.pageStart/pageEnd` 也可能为空。来源定位按以下顺序：

1. `KnowledgeChunk.blockIdRange.blockIndices` → `DocumentBlock.source.pageNumber`；
2. chunk metadata 中已有的 `pageNumber/page/pageNum`；
3. `DocumentOutline` 的 chunk 范围或页范围；
4. 都没有时仍返回文档名和原文块，但明确不展示页码。

## 3. 公开接口

### 3.1 消息与 SSE

- 非流式回答：原字段保持不变，新增 `sources`。
- SSE token：保持 `{ "t": "..." }`。
- SSE `done`：返回 `{ "sources": [...] }`。
- 历史消息：`ChatMessage.sources` 原样返回。

来源快照字段：

```ts
interface SourceCitation {
  citationLabel: string       // S1, S2...
  knowledgeBaseId: number
  knowledgeBaseName: string
  documentId: number
  chunkId: number             // 目录类虚拟结果可为 0
  documentName: string
  fileType: string
  fileHash: string
  chapter?: string
  pageStart?: number
  pageEnd?: number
  snippet: string
}
```

LLM 上下文统一标注 `[S1]`、`[S2]`，提示模型在受资料支持的结论后输出同号引用。若模型未输出编号，界面仍以“本次检索依据”展示前 3 条，不把它伪称为逐句引用。

### 3.2 鉴权来源接口

- `GET /api/student/sources/:documentId/chunks/:chunkId`：返回命中原文块与定位信息。
- `GET /api/student/sources/:documentId/file`：只对有权访问该 KB 的学生以内联方式返回原文件。

两条接口都按“用户 → 直接授权/项目/班级 → KB → 文档”重新鉴权，并携带来源快照中的 `fileHash` 校验教材版本；教材被替换后旧引用会明确失效，不会悄悄跳到新文件。前端打开 PDF 时先带 JWT 获取 Blob，再用浏览器 PDF 查看器的 `#page=N` 定位；不提供公开原文件 URL。

## 4. Embedding 选型与检索约束

- 模型：阿里云百炼 `text-embedding-v4`。
- 默认维度：1024，可通过 `EMBEDDING_DIMENSION` 调整。
- 接口单批最多 10 条；文档向量使用 `text_type=document`，问题向量使用 `text_type=query`。
- 存储：Phase 1 继续使用 `KnowledgeEmbedding.metadata.vector` + JS 余弦，暂不上 pgvector。
- 检索必须过滤 `embeddingModel` 和 `dimension`，不允许比较不同模型/维度。
- 学生请求不再现场建索引。索引未完成时返回明确的“知识库索引尚未就绪”，避免请求超时和半成品读取。

继续使用 JSON 向量是受控的阶段性取舍：当前教材规模可接受；当活跃 chunk 达到 1 万或检索 P95 超过 300ms，再单独迁移 pgvector/HNSW。

## 5. 最小解冻集

本需求本身要求修改冻结区，批准本执行版即视为对以下最小集合定向解冻：

- `backend/src/rag/`：embedding、检索模型过滤、引用解析、LLM 引用编号。
- `backend/src/student/`：消息来源持久化、权限过滤、鉴权来源接口。
- `backend/src/document-parser/`、`backend/src/ocr/`、`backend/src/knowledge-admin/`：统一向量入口。
- `backend/prisma/schema.prisma` 与一条 migration：仅新增 `ChatMessage.sources`。
- `frontend/src/views/student/AiTeacher.vue`：来源卡、原文预览、PDF 鉴权打开。

不改多模型路由、课程/练习业务、教师端交互、数据库中的其他模型。

## 6. 验收标准

- [ ] 新旧非流式/SSE/历史三条消息链路都有同一结构的 `sources[]`。
- [ ] 刷新或切换会话后，来源卡仍存在且可点击。
- [ ] PDF 来源能在浏览器跳到命中页；非 PDF 能显示命中原文块。
- [ ] 无权访问某 KB 的用户无法列出、选择或通过 source API 读取其文档。
- [ ] 检索只读取当前目标模型和维度；API 失败不回退 bigram。
- [ ] 整库迁移计算失败时旧向量未被删除；成功时事务内整库替换。
- [ ] 全仓搜索不存在新的 `char-bigram-512` 写入路径。
- [ ] Prisma generate、后端测试/构建、前端构建、健康检查通过。

## 7. 教材入库边界

`xiangyang-data` 是外部只读教材源，本次不移动或改写教材。代码链路完成后，通过现有知识库上传/解析入口导入；PDF 若为扫描件则走 OCR，TXT/DOCX 优先作为高质量主语料。正式入库和调用百炼生成向量需要运行环境提供 `DASHSCOPE_API_KEY`，缺少密钥时系统必须明确失败，不生成伪向量。
