# 七上数学结构化 RAG 持久化

关联 #1074。目标是把经 Agent 逐页阅读、可追溯到原书的鲁教版五四制七年级上册数学写入知识库 #63。原书 SHA-256 是 `6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea`，有 210 个物理页。

管理员从已有可信来源归档导入结构包；系统生成新的版本化 RAG，保留原页、正文、图形关系、AI 整理和题卡的不同状态。教师阅读页面的正式文章布局、AI 教练题卡选择/评分和人工语义核准保留在 #1074，不能由本次入库推导为完成。

## 用户故事

- 有 `knowledge_base:edit` 权限的管理员可复用同教材的已归档 PDF，只上传小型清单和结构 JSON，得到一个可读回的版本化教材文档。
- 同时拥有查看权限和目标知识库授权的管理员可用既有文档版本、目录和内容读取接口核对当前版本及其来源，而不会把来源库的旧 OCR 文档当成目标教材库的新版本。

## 验收标准

### AC-01：来源页与原文关系失败关闭

**用户功能：** 管理员提交结构包时，系统只接受每个原文块能在其声明物理页的 canonical 原文中找到的内容，并且页码、来源页、题卡的正文块和图形关系相互一致。

**最低保证：** 服务端核对原书 SHA-256、210 页逐页文本、正文块的 `physicalPageNumbers`/`sourcePageRefs`/文本、题卡的来源页/正文块/图形集合。结构包必须携带已审核章节目录；每个可检索正文块只准绑定一个物理页和一个来源页；该页必须属于它所属课时的审核页集，且课时声明的正文块集合必须与实际归属完全相同。题卡来源页集合必须恰好等于绑定正文块的物理页集合，主页面由该核验后的集合推导；题卡只能绑定本课时的正文块；题卡标记为 `source_checked` 的知识点还必须属于本课时并和题卡共用至少一个正文块。题卡图形还必须有题干明确的图号和同一正文块关系。任一来源不一致即在创建可用版本前拒绝。

**受保护行为：** 不把第 N 页文本保存成第 M 页 RAG，不将正文块移挂到其他课时；不把无法回到原页的 Agent 文本或题卡标为教材原文；失败不得切换旧版本、生成可检索块或写公开题库。

**复用决定：** 复用 `VerifiedTextbookImportService` 的版本化导入与 `DocumentVersionArtifactCompiler`，不使用 OCR、手写 SQL 或客户端提供的向量。

### AC-02：结构化内容按职责持久化

**用户功能：** 受权管理员导入可信包后，在同一版本化文档读回原页、经过原页验证的正文块、附原文依据的 AI 知识点文章、章节/知识点/图形关系和独立题卡 JSON。

**最低保证：** 原页保持 `sourceOnly`；原文块的图形引用进入版本块和检索元数据；原文依据已核对的 AI 整理保留 `pending_human_review`，并作为带 `knowledgePointKeys` 的候选 RAG 块；题卡 `answerKey:null`、`ragEligible:false`，不进入通用 RAG 块或公开题库。管理员文档预览在 root 指向 ready version 时，只读取该版本私有的 blocks、contents 或 chunks；除全局 `knowledge_base:view` 外，读取前必须复用目标知识库的 user/role grant 校验，缺失或未授权时明确失败，不能回退到 legacy 旧内容。

**受保护行为：** 题卡没有答案、评分或 AI 教练可调用资格时不得显示为可评分练习；AI 整理不得伪装成原书或人工审核结果；稳定引用不得在编译阶段丢失。

**复用决定：** 使用版本私有 contents/blocks/chunks 和现有版本/目录/内容读取接口；不新增第二套教材存储或知识库。

### AC-03：复用可信原件并走版本化写入

**用户功能：** 管理员可向目标教材库发起来源归档导入，服务端从同身份归档中提取同一 PDF，而不是重新上传 156 MB 原件。

**最低保证：** 路由要求 `knowledge_base:edit`，核对目标/来源库年级、学科、相同且非空的教材目录身份、PDF SHA-256 和大小；成功只通过版本化写入、向量门禁和版本切换进入 ready。

**受保护行为：** 无权限、跨教材、错误哈希、结构校验失败、编译/切换失败和中途重试均不得覆盖当前 ready 版本或直写生产数据库；同一已完成导入重试只返回既有版本。

**复用决定：** 复用 `CurriculumSourceBundleService` 的 immutable archive 提取和 `DocumentVersionWriteCutover` 的回执/版本切换，不读取 `.env`、服务器密码或数据库直连。

### AC-04：课时教学模块可按同一结构读回

**用户功能：** 阅读页及后续受控 AI 调用可从当前 ready 版本读出相同的课时结构：`知识点 → 思考与交流 → 例题与解答 → 思考与练习`，再按节点稳定引用读取对应知识点文章、原文块、图形或题卡。

**最低保证：** 服务端只从已校验的 `book-package.v2.json` 和 `question-cards.v2.json` 确定性生成 `TEXTBOOK_LESSON_MODULE`。每课时有且仅有四个固定顺序的模块；`activity` 原文块进入思考与交流，`example`/`solution` 进入例题与解答，`exercise`/`review` 与题卡进入思考与练习。模块中的每个节点只能引用同课时已验证实体，并保留来源页与图形引用。

**受保护行为：** 模块索引不复制教材正文、不靠标题正则或模型猜测重分组，也不新增 RAG 文本。模块和题卡均为 `ragEligible:false`；题卡继续 `answerKey:null`，不因页面可读而获得答案、评分或公开题库资格。

**复用决定：** 使用既有版本私有 contents 与内容读取接口，不新增数据库表、导入侧车或独立阅读页数据源。

## 可执行验证合同

| 验证 | 身份、环境与样本 | 操作步骤 | 通过标准 | 失败判据与恢复 | 层级与证据 |
| --- | --- | --- | --- | --- | --- |
| V-01 → AC-01 | 本地 backend；固定两页结构包、一个正文块、一个图形和一个题卡。 | 分别篡改正文块页码、正文块文本、跨页正文块、课时页集/正文块集合、题卡来源页、正文块、知识点和图形关系后调用结构包解析器。 | 每个篡改以精确 `STRUCTURED_TEXTBOOK_PACKAGE_*` 错误拒绝；未篡改包保留原文块图形引用。 | 任一篡改被接受、或出现 version/chunk 写入即失败；改回同一输入后可重新解析。 | 单测；保存精确提交、TAP 原始输出和包摘要。 |
| V-02 → AC-02 | 本地隔离 PostgreSQL、实际 Nest 服务、具查看/编辑权限与目标知识库 grant 的合成管理员；另有仅具全局查看权限、没有该 grant 的用户；通过 V-01 的小型可信包。 | 经正式 HTTP 导入 → 等待版本 ready → 用版本、目录、内容读取接口回读 contents/blocks/chunks；使用生产 `BlockifyService` 编译；再以无 grant 用户读取内容。另在私有产物落库后模拟 worker 中断、使 lease 过期并重放同一回执。 | 原页、正文块、带原文依据的 AI 知识点、图形引用和题卡 JSON 的数量/稳定引用与包一致；知识点摘要在候选 RAG 中可检索，题卡不在通用 chunk，答案为 null；无 grant 用户为 403。中断 generation 留为 failed，重试写入新 generation。 | 当前版本未 ready、引用丢失、知识点未进入候选 chunk、题卡进入 chunk、越权读取、刷新后读回漂移、或者在已落库的 generation 上重复写入均失败。 | 真实后端＋数据库；记录版本引用、脱敏 HTTP 收据、表计数和读回 JSON。 |
| V-03 → AC-03 | 本地临时隔离 PostgreSQL、实际 Nest 服务，已有同教材身份的 immutable source bundle；管理员与无权限读取夹具各一。 | 先经正式 HTTP 上传 ZIP 原件，再由目标库的来源归档路由只提交 manifest/sidecars；轮询当前版本，并在同版本和较新修订已 ready 后分别重放旧成功包。 | 管理员不重传 PDF 即创建同一 source hash 的 ready 版本；无权限读取为 403；完成包重放直接返回该包既有 `ready` 版本引用，即使已有较新 current version，也不多建版本。 | 任何路径重新上传 PDF、越权成功、覆盖当前 ready、重放回应 building、历史重放因投影修复返回冲突、或重试增加 generation 都失败；失败后修正输入并可安全重试。 | 真实 HTTP＋临时隔离数据库；不使用 `local-staging` 快照或生产凭据。 |
| V-04 → AC-04 | 本地 backend；固定两页结构包与实际 V17 包。 | 解析包并读取所有 `TEXTBOOK_LESSON_MODULE` contents；再经实际 Nest HTTP/隔离 PostgreSQL 读回版本私有 contents、blocks 与 chunks。 | 每个课时恰有四类模块；模块节点只指向同课时实体，题卡/模块均不可检索。 | 缺少、重复或越课时节点，或模块目录进入 chunk 即失败。 | 定向解析器与真实 HTTP/数据库读回；V17 只读解析摘要。 |

## 范围外与上线记录

原有 865 个候选正文块和 515 张候选题卡未通过逐页来源校验，已退出可导入范围，不能标为原题或供 AI 教练调用。实际生产写入、向量结果、AI 教练接线、正式阅读页面和人工语义核准仍需在 #1074 记录精确版本和独立验收，不能预先声称完成。

## 2026-10-21 视觉重读重建包

批次 `grade7-math-agent-visual-reread-20261012/structured-rag-v17-visual-source-checked` 已从 210 个物理页的逐页视觉阅读提案构建：1159 个原文块、310 个图形关系、38 个课时、86 条 AI 知识点和488张题卡。每个原文块均是声明物理页 canonical 原文的连续切片；每张题卡的题干、子问和选项均同时在声明物理页和所绑定原文块中复核。61 个目录边界或跨节片段只保留在原页 `sourceOnly`，不强挂到知识点；第 142、156、165 页的 3 张候选题卡因缺少精确正文块关系而未导出。

构建器会先用原目录页集复核视觉提案的课时归属：第 74 页“习题”留在 `2-4 问题解决策略：转化`，第 159–160 页“复习题”留在 `5-5 复习题`，而不会仅因题目语义与其他课时相近而改挂。任何提案标签与该页的既有课时页集冲突时，只有单一的真实页归属可被采用；无法确定的片段仍留在 `sourceOnly`。

知识点的名称、学习目标和讲解由 AI 按已有教材依据整理，`textbookDefinition` 始终是当前逐页核验原文块中的摘录。85 条有直接块映射的知识点写入其依据块的 `knowledgePointKeys`，可作为候选 RAG；另 1 条只确认到课时原页的语义关系保留待核，不进入 RAG。复习、综合实践等无独立概念条目的课时保留原目录作为稳定调用模块，不制造知识点。题卡仍没有答案键或评分，保持 `answerKey:null`、`ragEligible:false`；488 题均以课时作为唯一模块，168 题另有直接正文块支撑的知识点关系，其余320题保留为模块内待核；310 个图形继续与原文块关联，只有 9 张题卡同时满足明确图号和唯一正文块图形关系，不能因同页或宽泛块关系附带其他图形。每个课时另确定性生成知识点、思考与交流、例题与解答、思考与练习四个非检索模块，共152个，只保留同课时实体稳定引用、来源页和图形关系。导入清单带有由同一视觉重读结构生成的审核目录；服务端实际解析并编译该包得到 2095 个 contents、1244 个 RAG blocks、138 个 RAG chunks（其中 102 个原文块、36 个知识点摘要）、8 个 outlines、38 个 sections、488 张题卡，题卡和模块零进入 RAG。包 SHA-256 为 `baf34e586aa69faee9565fc2e35a0ac3c5dafee3d524207fab37411100cdbbdb`，题卡 SHA-256 为 `a63d9a421343e2984b8c11ca606b005aeb6e5e40521e87d0ef82e6192b64c74d`。

以上是本地包和编译器的证据，另见下方已执行的 V-02/V-03 合成入库验收；它不等同于把这份 210 页包写入目标服务器。目标服务器数据库写入、向量构建、AI 教练引用和人工语义核准尚未执行。

## 2026-10-21 同回执失败恢复

向量门禁等编译后阶段失败时，旧版本保持 `failed` 供审计，现有 ready 指针不变。相同的已审核教材回执再次提交时，服务仅在该回执仍指向同一失败版本时将其重新打开为 `accepted`，并用持久化的恢复后回执状态生成新的版本幂等键和 generation；即使在重开回执和新 generation 之间中断，下一次同回执请求仍会使用相同的恢复身份继续。若 worker 在产物落库后直接中断，则租约到期时先把旧 building generation 终结为 `failed(receipt_lease_expired)`，再重开 receipt 并创建新 generation，绝不向旧 generation 重写稳定 artifact ref。它不复写失败版本、不切换旧 ready，也不把失败回执当作成功重放。该恢复已由下述真实隔离 PostgreSQL/HTTP 用例覆盖。

## 2026-10-21 V-02/V-03 实际隔离入库验收

`backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts` 已在一次临时 loopback PostgreSQL 和实际 Nest HTTP 服务上执行通过。夹具先将双页 PDF 放入 ZIP，通过 `POST /knowledge-admin/:sourceKbId/source-bundles` 建立 immutable source bundle；随后目标库只上传 `manifest`、`book-package.v2.json` 与 `question-cards.v2.json` 到 verified-import 路由。导入最终为 ready，并通过版本和目录接口读回。

该次读回验证了 9 条私有 contents（两条 `PAGE`、原文块、AI 知识点、无答案题卡和四个课时模块）、2 条可检索 blocks/1 条由生产 `BlockifyService` 依最小块阈值归并的 chunk（原文块与已来源校验的知识点）、图形关系、`answerKey:null`、题卡和模块未进入 chunk、无目标知识库 grant 的全局查看用户读取为 403，以及相同导入重放直接读回同一个 `ready` versionRef、`reused:true` 且仍只有一个 generation。仅修改图形裁剪的审核 revision 会生成新的 current generation；随后重放裁剪前的历史成功包仍返回其原有 `ready` versionRef 和 `reused:true`，不新建 generation，也不改写新的 current projection。它还通过正式 `GET /knowledge-admin/documents/:id/content` 读取 root 指向的 ready generation，返回 `version_blocks` 和同版本私有 contents，未回退 legacy 表；已发布版本调用 legacy 文本保存返回 `409 versioned_document_content_immutable`，三张 legacy 内容表写入前后均为零。回执的修订身份保留升级前的教材事实，不把派生课时模块计入回执身份；因此旧 ready 包重放不新建 generation。随后以同一 immutable 原件提交新的审核 revision：向量门禁失败时保留旧 current，失败 generation 不被覆盖；另在 contents/blocks/chunks 已落库后有意中断 promotion，租约到期后重放同一回执，旧 generation 被标为 `receipt_lease_expired`，下一 generation 进入 ready。运行中发现 `TEXTBOOK_*` 内容类型超过旧的 `VARCHAR(20)`，因此新增迁移 `20261021010000_expand_document_version_content_type` 将 `rag.document_version_contents.content_type` 扩至 `VARCHAR(40)`；另以先降至 20、再执行该迁移的临时数据库确认字段为 40。macOS 的 `/var` 与 `/private/var` 同一路径别名也已在来源文件边界按 canonical path 校验，仍拒绝符号链接和根目录逃逸。

此验收使用合成的双页教材包，证明正式接口和数据库契约，不替代这份 210 页 V17 包的服务器导入、向量生成、生产读回或人工核准。
