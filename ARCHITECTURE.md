# ARCHITECTURE.md —— 当前架构契约

> 本文只写当前可由代码、配置或已接受 ADR 验证的事实。未来目标与迁移阶段见 `docs/可复用学习核心模块改造方案.md`；当前 API 与 V1/V2 兼容边界见 `CONTRACT.md`。

## 1. 架构摘要

当前系统是一个 Vue SPA + NestJS 模块化单体 + PostgreSQL 的业务服务，另有独立 OCR 进程和境外 AI 网关。后端共有 29 个 Module 文件。P1 已增加纯 `public/v1` LearningUnit Interface 和单一 Nest token，V1/V2 非流式消息与 V1 SSE Controller 已经由它进入现有实现；V2 非流式与 V1 SSE Chat 各自具备默认关闭的 Gateway 试点路径，通过业务模型 alias 和同一 `ChatCompletionPort` 调用网关。P2-A 新增版本化 `LearningEvidence.record/query` Interface；P2-B 新增版本化 `ContentSupply.resolve` Interface，把授权、就绪判断、文档范围、检索和来源组装隐藏在 Prisma Adapter 内，并让 V2 语义 Ask 经该 Interface 读取稳定内容引用。V2 的 outline/section 等兼容路径及教材导入仍直接依赖旧 RAG/Prisma；生产数据库尚未执行 P2-A 新增表 migration。

## 2. Module 权责与状态归属

| Module | 当前唯一职责 | 当前拥有/修改的状态 | 对外 Interface | 允许依赖 | 当前问题 |
|---|---|---|---|---|---|
| Frontend | 学生、家长、教师和管理端页面壳、交互与 HTTP 调用 | 页面临时状态、Pinia 状态 | `frontend/src/api/` | 业务服务 HTTP | 四类路由与角色限制已存在；家长学习投影和部分教师学情仍为占位，教师资源管理已有部分真实接口 |
| Identity & Access | 登录、用户、角色、权限、班级关系 | `User`、角色权限、班级成员关系 | Nest Controller + Guard | Prisma | 亲子与任课关系已在 Schema，但协同访问 Interface 尚未统一 |
| Learning Core P1 | 对外提供版本化 Ask 命令、流式事件和统一结果；内部提供 Chat 网络 Seam | 不直接拥有表；通过 Legacy Adapter 沿用 V1/V2 当前写入 | `LearningUnit.execute/stream`；内部 `ChatCompletionPort.complete/stream` | Student V1/V2 现有服务、AI Gateway | 非流式 HTTP 与 V1 SSE 已切入；V1/V2 Gateway 试点仍默认关闭，状态所有权未迁移 |
| Learning Evidence P2-A | 类型化记录、并发安全幂等、冲突识别和按学生查询学习事实 | 追加式 `LearningEvidenceRecord`、幂等键和证据来源 | 内部版本化 `LearningEvidence.record/query` | PostgreSQL/Prisma；受信任的 LearningUnit/任务 Module | 仅 V2 Ask 已接入；旧 `StudyRecord`、练习、错题、订正和任务写入尚未收口 |
| Content Supply P2-B | 按调用者和稳定内容引用提供可用教材片段与来源身份 | 不拥有业务真相；封装知识库/文档派生状态的读取与 RAG 调用 | 内部版本化 `ContentSupply.resolve` | Prisma、RAG、学生知识库授权 | 当前仅 V2 语义 Ask 接入；导入命令、outline/section 兼容路径尚未收口 |
| Student V1 | 学生问答、课程、练习、错题、任务、报告与来源访问 | 多个学习相关表、聊天 V1 | `/student/*`；问答由 LearningUnit 适配 | Prisma、RAG、AI Router、Auth | 内部仍过宽；SSE 生成已去除 Express 依赖，但状态所有权与其他 Module 仍重叠 |
| Student V2 | V2 会话、消息、反馈和知识库切换 | `ChatSessionV2`、`ChatMessageV2`、反馈；Ask 成功时事务内委托 LearningEvidence 写事实 | `/student-v2/*` | Prisma、ContentSupply、RAG 兼容路径、LearningEvidence、Chat Gateway 路由配置 | 语义 Ask 已使用稳定内容引用；outline/section 与其他路由仍在兼容窗 |
| Teaching Administration | 教材、课程、班级、项目与教学配置 CRUD | 教材、课程、章节、知识点、班级、项目 | 各管理 Controller | Prisma、AI 模型配置 | 面向资源 CRUD，尚未形成“教师发现—干预—回收”的深 Module |
| Knowledge Ingestion | 文档上传、解析、分块、章节树、向量化和重处理编排 | 知识库、文档、内容块、章节树、Embedding | `/knowledge-admin/*` | Prisma、Parser、Blockify、Outline、RAG、OCR | 编排集中但依赖链深，异步与失败状态需要用真实流程验证 |
| RAG & Model Calling | Embedding、检索、引用组装和 LLM 请求 | Embedding 与检索派生数据；`TokenUsage` 尚未由当前 RAG 调用链记账 | Nest provider methods、内部 `ChatCompletionPort` | Prisma、Outline、AdapterRegistry、AI Gateway | V2 非流式与 V1 SSE 可走 Gateway；Embedding、管理端及默认关闭路径仍可在业务服务内持有凭据并直连提供商 |
| OCR | 调用独立 OCR 进程并把结果写回文档处理链 | OCR 结果及后续章节/向量派生状态 | `OcrService` | Prisma、Outline、RAG、Blockify、OCR HTTP | 远程进程是实际 Seam，但 Interface 仍与持久化编排耦合 |
| Persistence | 提供 PostgreSQL 连接和 Prisma Client | 全部业务权威数据 | 全局 `PRISMA` token | PostgreSQL | 几乎所有 Module 可直接写库，领域状态缺少单一拥有者 |
| AI Gateway | 境外鉴权并转发模型请求 | 仅运行配置；不得持久化业务数据 | `/v1/chat/completions`：model alias、fallback、超时、稳定错误 | 模型提供商 | Chat 契约和业务侧 Port 已验证；V1 SSE/V2 非流式试点默认关闭且未发布生产配置，Embedding 尚未实现 |

## 3. 当前代码依赖图

```mermaid
flowchart LR
    FE["Vue Frontend"] --> HTTP["Nest Controllers"]
    HTTP --> CORE["LearningUnit public/v1\nAsk + V1 SSE"]
    HTTP --> S1["Student V1\n其他路由"]
    HTTP --> S2["Student V2\n其他路由"]
    CORE --> LEGACY["Legacy Tutor Adapter"]
    LEGACY --> S1
    LEGACY --> S2
    S2 --> EVIDENCE["LearningEvidence v1\nrecord/query"]
    S2 --> SUPPLY["ContentSupply v1\nresolve"]
    HTTP --> ADMIN["Teaching Administration"]
    HTTP --> INGEST["Knowledge Ingestion"]
    S1 --> RAG["RAG & Model Calling"]
    S2 --> RAG
    SUPPLY --> RAG
    SUPPLY --> DB
    S1 --> ROUTING["ChatGatewayRouting"]
    S2 --> ROUTING
    RAG --> CHATPORT["ChatCompletionPort"]
    CHATPORT --> GATEWAY["Stateless AI Gateway"]
    S1 --> AIROUTER["AI Router"]
    MODEL["AI Model Config / Adapters"]
    INGEST --> RAG
    INGEST --> OCR["OCR Orchestration"]
    OCR --> OCRPROC["ocr-service"]
    RAG --> MODEL
    S1 --> DB["Global Prisma"]
    S2 --> DB
    EVIDENCE --> DB
    ADMIN --> DB
    INGEST --> DB
    RAG --> DB
    OCR --> DB
    MODEL --> PROVIDER["Model Provider / legacy configured URL"]
    GATEWAY --> PROVIDER
    S1 -.->|direct fetch| PROVIDER
    ADMIN -.->|direct fetch| PROVIDER
    RAG -.->|LLM / Embedding direct path| PROVIDER
```

箭头表示左侧代码依赖右侧。虚线标出当前绕过统一 Adapter/网关的直连路径；`Global Prisma` 直连同样是事实，不是目标依赖方向。

## 4. 运行时核心流转

### 学生教材问答

```mermaid
flowchart LR
    STUDENT["学生"] --> FE["学生页面"]
    FE --> API["Student V1/V2 Controller"]
    API -->|"V1/V2 非流式 + V1 SSE"| UNIT["LearningUnit public/v1"]
    UNIT --> ADAPTER["Legacy Tutor Adapter"]
    ADAPTER --> CHAT["Student V1/V2 当前实现"]
    CHAT --> SUPPLY{"V2 语义 Ask?"}
    SUPPLY -->|"是"| CONTENT["ContentSupply resolve\n授权 + 就绪 + 范围 + 来源"]
    CONTENT --> RETRIEVE["RAG 检索与引用"]
    SUPPLY -->|"否：兼容窗"| RETRIEVE
    RETRIEVE --> DB["PostgreSQL 教材/会话数据"]
    CHAT --> ROUTE{"V2 非流式或 V1 SSE\n对应 Gateway 试点开启?"}
    ROUTE -->|"是：业务 alias"| GATEWAYLLM["LlmService Gateway complete/stream"]
    GATEWAYLLM --> PORT["ChatCompletionPort"]
    PORT --> GATEWAY["无状态 AI Gateway"]
    GATEWAY --> PROVIDER["模型提供商"]
    ROUTE -->|"否：兼容窗"| LEGACYLLM["LlmService 直连 complete/stream"]
    LEGACYLLM --> MODEL["当前模型 Adapter / 直连"]
    PROVIDER --> CHAT
    MODEL --> CHAT
    CHAT --> DB
    CHAT -->|"V2：与消息同事务"| EVIDENCE["LearningEvidence\ntutor_answered"]
    EVIDENCE --> DB
    CHAT --> FE
```

### 教材导入与重建

```mermaid
flowchart LR
    ADMIN["管理员上传/重处理"] --> KA["Knowledge Admin"]
    KA --> PARSE["Document Parser"]
    KA --> OCR["OCR Orchestration"]
    OCR --> WORKER["ocr-service"]
    KA --> BLOCK["Blockify"]
    KA --> OUTLINE["Outline"]
    KA --> EMBED["Embedding"]
    PARSE --> DB["PostgreSQL / uploads"]
    WORKER --> KA
    BLOCK --> DB
    OUTLINE --> DB
    EMBED --> DB
```

## 5. 已存在的真实 Seam 与 Adapter

| Interface / Seam | 定义位置 | 调用方 | Adapter | 约束唯一来源 |
|---|---|---|---|---|
| 学习问答公开 Interface | `backend/src/learning-core/public/v1/` 的 `LearningUnit` 和 `LEARNING_UNIT` | Student V1/V2 非流式 Controller、Student V1 SSE Controller；未来业务 Module | 生产 `LegacyTutorLearningUnit`；测试 `InMemoryLearningUnit` | 代码 Interface + `CONTRACT.md` |
| 学习事实内部 Interface | `backend/src/learning-core/evidence/public/v1/` 的 `LearningEvidence` 和 `LEARNING_EVIDENCE` | 受信任的 LearningUnit/任务 Module；当前首个调用方是 Student V2 Ask | 生产 `PrismaLearningEvidenceAdapter`；测试 `InMemoryLearningEvidence` | ADR-0002 + `CONTRACT.md`；角色 Controller 不得直接写入 |
| 内容供给内部 Interface | `backend/src/learning-core/content/public/v1/` 的 `ContentSupply` 和 `CONTENT_SUPPLY` | LearningUnit 与未来测评/推荐 Module；当前首个调用方是 V2 语义 Ask | 生产 `PrismaContentSupplyAdapter`；测试 `InMemoryContentSupply` | `CONTRACT.md`；调用方不得读取解析、向量、文件路径或 ORM 字段 |
| AI Chat 网络 Seam | `backend/src/learning-core/ports/chat-completion.port.ts` | V2 非流式与 V1 SSE LLM 兼容实现 | 生产 `HttpChatCompletionAdapter`；测试 `InMemoryChatCompletionAdapter` | ADR-0001 + `docs/AI调用边界迁移清单-2026-08-23.md` |
| 模型提供商适配 Interface | `backend/src/ai-models/adapters/provider-adapter.interface.ts` | RAG、AI 模型管理 | DeepSeek、OpenAI、Anthropic、Ollama 等 Adapter | 代码 Interface |
| OCR 网络 Seam | `backend/src/ocr/ocr.service.ts` 的 OCR 请求行为 | Knowledge Ingestion | `ocr-service/server.js` 的 HTTP 实现 | 代码 + `OCR_SERVICE_URL` |
| 数据库连接 Interface | `backend/src/database/database.module.ts` 的 `PRISMA` token | 多数后端 Module | Prisma/PostgreSQL | Prisma Schema |
| AI 网关部署 Seam | 境外网关 HTTP | 业务服务模型调用 | `prototypes/ai-gateway-prototype/` 当前验证实现 | ADR-0001；正式接入状态见 PROJECT_STATUS |

## 6. 更新与验证

- 新增、删除、拆分或合并 Module，或改变状态拥有者、Interface、依赖和核心流转时，同次更新本文。
- 未来方案不得提前画入当前依赖图；完成一阶段迁移后再把对应边改成事实。
- 审计时抽查 `app.module.ts`、各 `*.module.ts`、构造器注入、Controller 路由、Prisma 写入和环境配置。
- 发现业务代码绕过既定 Interface、多个 Module 同写同一状态或图中 Module 已不存在时，记入 `PROJECT_STATUS.md`；难回退选择同时写 ADR。
