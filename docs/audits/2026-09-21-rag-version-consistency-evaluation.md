# RAG 版本读取一致性评测（#729）

## 结论

一次 AI 教练对话在开始时固定每份教材的当前 ready 版本和其当前向量生成批次。背景、目录、正文检索、就绪判断、引用和学生端原文打开都使用这份快照；同一轮中即使有新版本被提升，也不会混入新旧内容。

## 覆盖场景

- 版本分块与旧分块数值 ID 相同时，引用按 `documentVersionId` 从版本表解析，返回版本文件快照和版本正文。
- 只有版本分块和版本向量的知识库可判定为语义索引就绪。
- 对话开始后 ready 指针变化时，本轮继续读取开始时选定的版本；下一轮才读取新版本。
- 版本分块查询限定为快照中的 `documentVersionId`；向量查询限定为对应的 `(documentVersionId, embeddingGenerationId)` 对。
- 目录结构缺失时，版本化教材只从 `document_version_blocks` 回退；版本中没有目录内容会明确未命中，绝不读取旧 `document_blocks`。
- 版本目录结果携带文档版本、文件名、文件哈希；多教材目录按文档分别返回，引用页码从同一版本的内容与大纲解析。
- 语义就绪判断复用对话快照，且版本向量同时按模型别名、维度和 `ready` 状态过滤。
- 学生端来源卡片、访问票据和文件读取都携带 `documentVersionId`；文件服务从不可变版本 source 打开对应文件，并在首字节前再次做授权与哈希校验。

## 检索成本评估

旧路径会读出满足 `status = ready` 的所有历史版本分块、向量，再在应用层依据当前指针过滤。新路径把选择条件下推到 PostgreSQL：每份当前版本教材最多读取一个已选版本和一个已选向量生成批次。

因此，对单份拥有 H 个历史 ready 版本的教材，版本分块和向量候选读取从与 H 成正比收敛为 1 份当前版本。该结论来自查询谓词与回归断言，不把本机小样本耗时表述为线上吞吐量基准。

## 初始修复验证

- 先运行新增的 4 个失败用例，分别复现引用串表、纯版本向量未就绪、单轮混读和历史版本未下推。
- 修复后：RAG 相关定向回归 99/99 通过。
- `bash backend/scripts/test-rag-schema-cutover.sh`：empty 与 stage1 两种迁移起点均通过，并在临时 PostgreSQL 中验证 `rag` 实表读取和 `public` 冻结副本。
- `bash scripts/local-ci.sh --check backend`：后端 2,103 测试，2,084 通过、43 条条件跳过、0 失败；RAG 质量与案例门禁通过。

## 评审补验

- `node --test --require ts-node/register test/rag-version-consistency.spec.ts test/embedding.service.spec.ts test/source-citation.service.spec.ts test/content-catalog-source-file-owner.spec.ts test/student-learning-material-catalog-http.spec.ts test/source-file-ticket.service.spec.ts`：49/49 通过。覆盖版本目录到引用的文件哈希和页码、目录不回退旧表、快照就绪判定、模型不匹配拒绝、版本文件 HTTP 打开、撤销授权和哈希不匹配拒绝、访问票据绑定版本。
- `node --experimental-strip-types --test test/learning-materials.spec.mjs`：3/3 通过。验证学生端来源卡片将版本标识传给 canonical 文件读取。
- `npx tsc --noEmit`（`backend`）及 `vue-tsc -b && vite build`（`frontend`）通过。

## 第二轮评审修复

- V1 的版本化原文下载不再把 `storageObjectRef` 当作操作系统路径。它通过私有不可变源存储解析并验证内容寻址对象，返回受根目录约束的绝对路径；控制器仍在发送前执行文件大小与 SHA-256 校验。
- `readConversationContext()` 在重查文档后只保留回合开始时快照中已有的文档；`retrieve()` 也把有快照的调用限定到快照成员。快照内 `versionId = null` 的旧文档继续可读，快照外的新文档本回合被排除。
- `node --test --require ts-node/register test/student-versioned-source-file.spec.ts test/rag-version-consistency.spec.ts test/document-version-source-storage.spec.ts test/source-file-ticket.service.spec.ts`：19/19 通过。V1 用真实 `sha256/<前缀>/<哈希>` 文件验证直接下载和票据下载，且撤销授权、请求哈希错误、磁盘内容哈希漂移和对象引用路径逃逸均被拒绝；RAG 用实际“先快照 A、回合中发布 B”的上下文→目录回退路径验证本回合只返回 A，下一回合才纳入 B。
- `npx tsc --noEmit`（`backend`）通过。
- 合并前定向回归：`node --test --require ts-node/register` 运行 RAG、嵌入、引用、canonical 原文、V1 原文、票据与源存储用例共 59/59 通过。

## 发布门禁回归修复

- 完整 CI 发现版本化读取开关关闭时的回归：上下文重查文档后不应按不存在的快照过滤，否则连续追问不会触发检索。现已改为仅在快照存在时限制快照成员。
- `node --test --require ts-node/register test/conversation-background.spec.ts test/rag-version-consistency.spec.ts`：14/14 通过；覆盖开关关闭时的连续追问，以及开关开启后的版本快照边界。

本次没有新增数据库迁移，也没有修改或删除 `public` 冻结副本。
