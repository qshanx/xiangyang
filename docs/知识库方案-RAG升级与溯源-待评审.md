# 知识库方案：RAG 语义升级 + 可点击溯源（待评审）

> 版本：v1 待评审　|　范围：向阳学力系统 知识库(KB)/RAG　|　目标读者：技术评审（Codex）
> 评审方式：本文自洽，所有结论均标注了一手代码位置，可直接核验。文末有「请重点评审的问题清单」。

---

## 0. 一句话结论

**知识库不需要重建。** 现有系统已具备混合检索、多模型回答、以及完整的溯源数据链路；唯一实质硬伤是 embedding 用的是字符哈希（抓字面不抓语义）。本方案做两件事，且**零 schema 改动**：

1. **回答质量**：把 `embedText()` 从"本地字符二元哈希"换成"调用真语义 embedding 模型"（推荐阿里云百炼 `text-embedding-v3`）。向量仍存现有字段，检索逻辑不变。
2. **可点击溯源**：回答响应 additive 增加 `sources[]`（知识库/文档/章节/页码/原文片段），前端渲染为可点击引用卡，点击跳转到教材对应位置。

---

## 1. 背景与需求

### 1.1 业务需求（来自需求方）
- **R1 回答问题**：学生选定知识库后提问，系统基于该知识库内容作答。
- **R2 可点击溯源**：回答要能"链接到知识库的位置"——用户可点击查看本次回答**用的是哪个知识库、命中哪份教材的哪一页/哪一章**，并能跳转/预览原文。
- **R3 选择知识库**：用户提问前可选择使用哪个知识库。

### 1.2 硬约束（项目治理冻结令）
项目文档 `教师端架构重构分析报告.md`（约第 288–305 行）定义了"绝对禁止修改（第一原则）"，其中与本方案相关：
```
✅ 知识库管理  → 禁止修改文档管理/RAG/Prompt绑定
✅ RAG 流程    → 禁止修改检索/Embedding
✅ AI 调用逻辑 → 禁止修改 LLM 路由/多模型调度
✅ 数据库结构  → 禁止修改 schema.prisma
✅ 学生端所有页面 → 禁止修改
```
**因此本方案的一切改动都落在冻结区内，需要需求方针对本方案定向解冻。** 方案已把改动面卡到最小（见 §5）。

---

## 2. 现状（一手证据，可核验）

代码路径均相对 `backend/src/`。

### 2.1 Embedding —— 唯一硬伤
- 文件：`rag/embedding.service.ts`
- 实现：`embedText()` 用**字符 bigram + unigram 哈希**映射到 512 维向量并 L2 归一化。注释自述"Can be upgraded to neural embeddings"。
- 存储：向量以 JSON 数组存入 `KnowledgeEmbedding.metadata.vector`；`vectorId = "char-bigram-512:${chunkId}"`；`embeddingModel = "char-bigram-512"`；`dimension = 512`。
- **问题**：bigram 哈希只捕捉字面共现，无法捕捉语义。例："勾股定理"与"直角三角形三边关系"相似度会很低。这直接拉低 RAG 召回质量。

### 2.2 检索 —— 架构其实不差（混合检索）
- 文件：`rag/retrieval.service.ts`，返回类型 `ChunkResult`：
  ```ts
  interface ChunkResult { chunkId; documentId; fileName; content; score; knowledgeBaseId }
  ```
- 三路混合：
  1. **向量召回**：`findMany` 拉取该 KB 全部 `KnowledgeEmbedding` → 内存中 JS 逐条余弦（`embedder.cosineSimilarity`）→ 排序取 topK。
  2. **关键词兜底**：`keywordSearch()` 用 Prisma `content contains` 做 LIKE 命中计数。
  3. **意图路由**：`detectIntent()` 识别"有哪些章节/单元/目录"等意图 → 直接返回 `DocumentOutline` 组织的目录，不走向量。
- **评价**：混合检索 + 意图路由是合理设计。瓶颈只在向量召回用的是"哈希向量"。

### 2.3 溯源数据 —— 已经在库里，只是没透到前端
Schema（`prisma/schema.prisma`）中相关模型字段：
| 模型 | 可用于溯源的字段 |
|---|---|
| `ChunkResult`（检索返回） | 已带 `knowledgeBaseId` + `documentId` + `fileName` |
| `KnowledgeChunk` | `metadata`（页码/标题/层级）、`blockIdRange`→`DocumentBlock` |
| `KnowledgeDocument` | `fileName`、`filePath`、`totalPages` |
| `DocumentOutline` | `chapterNo`/`chapterLabel`/`chapterTitle`、`pageStart`/`pageEnd`、`chunkStartIndex`/`chunkEndIndex` |
| `DocumentSection` | `sectionNo`/`sectionTitle`/`pageNumber` |
| `DocumentBlock` | `content`、`isPreviewVisible`、`isRagEligible`（预览用） |
| `KnowledgeEmbedding` | `chunkId`/`vectorId`/`embeddingModel`/`dimension`/`metadata` |

**关键点**：`KnowledgeEmbedding.dimension` 在 schema 里默认值就是 **1536**——说明数据模型**当初就是为真 embedding 预留的**，bigram-512 只是未接 API 的临时占位。换真 embedding **无需改 schema**。

### 2.4 环境与依赖（现成可用）
- 后端已装：`pdf-parse`、`mammoth`(docx)、`tesseract.js`(扫描件 OCR)、`pdfjs-dist`、`xlsx`、`https-proxy-agent`、`global-agent`。
- 前端已装：`markdown-it`、`element-plus`、`pinia`、`vue-router`。
- 部署：阿里云 ECS，处于 GFW 内（`.env` 有 `HTTPS_PROXY`）；`.env` 预留 `DASHSCOPE_API_KEY`/`DEEPSEEK_API_KEY`/`OPENAI_API_KEY`（当前为空）。
- 解析入库流水线（`document-parser`/`knowledge-admin`）已存在，能产出 chunk/block/outline。

### 2.5 教材语料（已归置，待入库）
- 位置：项目外 `../xiangyang-data/教材/数学七年级下册/`（鲁教版五四制七年级下册·数学）
- 构成：教材 PDF 39MB + `七年级下册数学知识库.txt` + `知识总结/` + `单元测试/`(docx) + `专项练习/`(docx，原卷版/解析版/知识清单/复习讲义)
- 风险：教材 PDF 可能是**扫描件**（需走 OCR，质量待验证）；docx 为文本型（mammoth 直接解析，质量高）。

---

## 3. 技术选型

### 3.1 回答问题（R1）

| 层 | 选型 | 取舍理由 |
|---|---|---|
| **Embedding 模型** | 阿里云百炼 `text-embedding-v3`（默认 1024 维） | 国内直连无需翻墙；中文语义强；按量计费极低；`.env` 已留 key 槽 |
| **向量存储** | **阶段1：沿用现有 JSON 存储**（`KnowledgeEmbedding.metadata.vector`） | 单教材/几千 chunk 规模，内存 JS 余弦 <50ms，无需引入新基建，且**不动 schema** |
| **向量索引** | **阶段2 才上 `pgvector`** + HNSW/IVFFlat | 仅当 chunk 数上万或多教材并发才需要；届时需改 schema+DB，单独解冻 |
| **检索** | **保留现有 hybrid（向量+关键词+意图路由）** | 逻辑无需改，只是喂进去的向量从"哈希"变"语义" |
| **解析入库** | 复用 `document-parser`（pdf-parse/mammoth/tesseract） | 已实现 |
| **LLM 回答** | 复用现有多模型适配器（DeepSeek/DashScope/OpenAI 路由） | 已实现 |

**备选与否决理由（供评审挑战）**：
- *本地 bge-m3*：不花 API 钱、数据不出服务器，但吃内存/CPU，ECS 配置低时慢；且需下载模型（GFW 内下载 HF 麻烦）。→ 备选，非首选。
- *OpenAI text-embedding-3-small*：英文/通用最强，但必须走代理，国内稳定性差。→ 备选。
- *直接上 pgvector*：现阶段单教材规模用不上 ANN 索引，且要动 schema（冻结区），过度设计。→ 推迟到阶段2。

### 3.2 可点击溯源（R2）+ 知识库选择（R3）

- **溯源数据链路**（§2.3 已证明数据齐全）：检索返回的 `ChunkResult` 已带 kb/doc/fileName；结合 `chunk.metadata` 页码、`DocumentOutline` 章节页码，即可拼出"知识库 → 教材 → 章 → 页 → 原文片段"。
- **KB 选择**（R3）：学生端提问前选 `selectedKbIds` 的能力**已存在**（见 `AI会话全链路现状说明书.md`）。本方案补充"回答后高亮本次实际命中的 KB"。

---

## 4. 详细设计

### 4.1 Embedding 替换（唯一模型改动）
- 只改 `embedding.service.ts` 的 `embedText()`：由本地哈希 → 调 `text-embedding-v3`（走 `HTTPS_PROXY`/`global-agent`，批量 embed，失败重试）。
- 存储/字段**不变**：向量仍写 `metadata.vector`；`embeddingModel` 改为 `"text-embedding-v3"`；`dimension` 写实际维度（1024）。
- **异步化影响**：`embedText()` 由同步变异步（网络调用），检索侧 query 向量化处需加 `await`（1 处）。这是本方案唯一触及 `retrieval.service.ts` 的地方，且是机械改动，不动检索算法。
- **模型混用问题**：新旧向量不可跨模型比较。→ 迁移策略：**全量重新 embed**（`embedText` 换模型后，对存量 chunk 重跑 `embedKnowledgeBase()`）；`embeddingModel` 字段用于识别/校验。
- **降级容错**（建议）：API 不可用时，query 端可临时回退 bigram（降级但不中断）；入库端 embed 失败则标记 `embeddingStatus=3` 由人重试。

### 4.2 溯源输出（后端 additive）
回答响应体新增字段（不改现有字段）：
```jsonc
{
  "answer": "……",
  "sources": [
    {
      "kbId": 12, "kbName": "七年级下册·数学",
      "docId": 45, "docName": "《数学七年级下册》",
      "chapter": "第七章 二元一次方程组", "page": 123,
      "snippet": "命中的原文片段（100~200字）",
      "chunkId": 8901
    }
  ]
}
```
- 数据来源：`ChunkResult` + `KnowledgeChunk.metadata`(页码) + `DocumentOutline`(章节，可用 `chunkStartIndex/EndIndex` 或 `pageStart/End` 反查命中 chunk 所属章)。
- 位置：在回答组装处（`llm.service`/RAG 输出层）把已检索到的 topK chunk 映射成 `sources[]`。属**新增字段**，不改回答正文逻辑。

### 4.3 前端引用卡（学生端，冻结区）
- 答案下方渲染"引用来源"区：每条 source 一张可点击卡片 `📘《教材名》· 第X章 · P页码`。
- 点击行为：
  - PDF 教材：`window.open(fileUrl + '#page=' + page)` 浏览器原生跳页（最省事，`filePath` 已有）；
  - docx/文本：展开 `DocumentBlock` 原文预览（`isPreviewVisible=true` 的块）。
- 顶部显示"本次回答基于：【七年级下册·数学】"并高亮实际命中 KB。
- 依赖：`markdown-it` 已在，加一个引用组件即可；PDF 跳页用浏览器内置查看器，无需额外库。

---

## 5. 落地边界（改动面 = 最小解冻集）

| 要改的位置 | 属冻结项 | 改动性质 | 碰 schema |
|---|---|---|---|
| `rag/embedding.service.ts`（换模型） | RAG/Embedding | 替换一个函数实现 | ❌ |
| `rag/retrieval.service.ts`（query 向量化加 `await`） | RAG/检索 | 1 行机械改动 | ❌ |
| 回答输出层加 `sources[]` | RAG 输出 | **纯新增字段** | ❌ |
| 前端引用组件 + 命中高亮 | 学生端页面 | **纯新增 UI** | ❌ |
| 检索 hybrid 核心算法 / schema / 其余后端 | — | **一律不动** | — |

**不改**：schema.prisma、检索三路混合逻辑、意图路由、LLM 多模型路由、权限、其余业务模块。

---

## 6. 教材入库流程（这批七下数学）

1. 教师端建 KB「七年级下册·数学·鲁教版五四制」，绑年级/学科/教材版本。
2. 上传 `xiangyang-data/教材/` 下文件 → 现有解析流水线产出 `KnowledgeChunk`/`DocumentBlock`/`DocumentOutline`。
   - 教材 PDF 若为扫描件 → tesseract OCR（慢，`qualityStatus` 会标注质量，需人工抽验）；docx → mammoth 直接解析。
3. 触发 `embedKnowledgeBase()`（新模型）→ 写向量 → `embeddingStatus=2`。
4. 学生选该 KB 提问，验证：回答准确性 + 引用卡可点击跳页。

---

## 7. 成本 / 性能

- **一次性 embed**：整套教材粗估数百万 token，`text-embedding-v3` ≈ ¥0.0005/千 token → **总计约几元**。
- **单次提问**：query 向量化 ~50 token（成本忽略）；向量检索 <50ms（几千 chunk 内存余弦）。
- **规模阈值**：chunk 数达数万或多教材高并发时，JS 全量余弦成为瓶颈 → 触发阶段2 上 pgvector。

---

## 8. 风险与缓解

| 风险 | 影响 | 缓解 |
|---|---|---|
| DashScope API 不可用/超配额 | 入库或提问失败 | 入库失败标 `embeddingStatus=3` 可重试；query 端降级回退 bigram |
| 教材 PDF 是扫描件 | OCR 质量差、乱码 | `qualityStatus` 标注 + 人工抽验；docx 版本作主力语料 |
| 新旧向量混用 | 相似度失真 | 全量重新 embed，`embeddingModel` 校验，禁止跨模型比较 |
| `embedText` 异步化遗漏 await | 检索静默出错 | 全量搜索 `embedText(` 调用点，逐一加 await |
| 解冻后误伤冻结逻辑 | 回归 | 改动面严格限 §5 表；提交前跑健康检查 `scripts/health-check.sh` |

---

## 9. 分阶段与验收标准

### Phase 1（推荐先做）：换 embedding + 溯源
**验收**：
- [ ] 同一批测试问题，`text-embedding-v3` 相比 bigram 的 topK 命中率显著提升（人工评 10~20 题）
- [ ] 回答响应含 `sources[]`，字段完整（kbName/docName/chapter/page/snippet）
- [ ] 前端引用卡可点击，PDF 跳到正确页 / docx 展开正确原文块
- [ ] 顶部正确显示并高亮"本次命中知识库"
- [ ] `npm run build` 绿；`scripts/health-check.sh` 全 PASS

### Phase 2（规模化再做）：pgvector
**触发条件**：chunk 数上万 / 多教材多并发。
**验收**：pgvector 扩展 + HNSW 索引；检索 P95 延迟达标；召回与 Phase1 一致或更好。

---

## 10. 请重点评审的问题清单（给 Codex）

1. **选型**：单教材规模下"沿用 JSON 存向量 + JS 余弦、推迟 pgvector"是否合理？还是应一步到位上 pgvector（代价是动 schema/解冻）？
2. **embedding 模型**：`text-embedding-v3`(1024维) 对初中数学中文语料是否够用？是否值得对比 bge-m3 本地方案？
3. **异步化**：`embedText()` 由同步改异步，除检索 query 向量化外，是否还有其他同步调用点会被漏掉？（请指出 `rag/` 内所有调用点）
4. **溯源准确性**：用 `DocumentOutline.chunkStartIndex/EndIndex`（或 `pageStart/End`）反查命中 chunk 所属章节/页码，是否可靠？边界情况（跨章 chunk、无 outline 的 docx）如何兜底？
5. **冻结边界**：§5 的"最小解冻集"是否真的不触及检索核心算法与 schema？有没有被忽略的连带修改？
6. **迁移**：全量重新 embed 期间，新旧向量并存的时间窗内检索是否会失真？是否需要"embed 完成前不切换检索模型"的开关？
7. **容错**：query 端"API 失败回退 bigram"会导致同一 KB 内混用两种向量比较——这个降级是否弊大于利？是否应直接报错而非降级？

---

## 附：一手代码索引（便于评审核验）
- `backend/src/rag/embedding.service.ts` —— 现 bigram 实现 + 存储
- `backend/src/rag/retrieval.service.ts` —— 混合检索 + `ChunkResult`
- `backend/src/rag/llm.service.ts` —— 回答组装（`sources[]` 注入点）
- `backend/prisma/schema.prisma` —— KB 相关 9 模型（含 `KnowledgeEmbedding.dimension` 默认 1536）
- `教师端架构重构分析报告.md` —— 冻结令（第一原则清单）
- `AI会话全链路现状说明书.md` —— 现有 KB 选择/会话链路
