# 项目能力与执行入口

以下路径相对仓库根。调用前读当前源码/参数和对应 Issue，核实工作区版本、环境配置及行为；历史记录或另一个分支存在某入口，不代表当前环境已部署。

## 本地环境

唯一完整环境入口：`bash scripts/local-staging.sh <sync|start|status|stop>`。

- PostgreSQL：`xiangyang_staging`，127.0.0.1:55433。
- 后端：127.0.0.1:3011；前端：127.0.0.1:5181；OCR：127.0.0.1:3091。
- 教师复核：`http://127.0.0.1:5181/teacher/textbook-knowledge-review`。
- `sync` 会替换测试库，不能作为每轮运行的默认操作。数据库快照、服务和课程数据要核实当前占用。

### 固定数据与上传位置

阿磊本机的主项目目录为 `/Users/daoer/D 盘/PythonProject/电商/xiangyang`；固定数据根为其 `.local-staging`。本地教材识别、数据导入和页面验收复用这一物理目录，不随代码分支或临时 worktree 创建第二份默认验收环境。

| 用途 | 固定位置（相对主项目目录） |
| --- | --- |
| PostgreSQL 目标 | `127.0.0.1:55433/xiangyang_staging` |
| 数据库持久文件 | `.local-staging/postgres/data/` |
| 本地导入/后端配置 | `.local-staging/backend.env` |
| 普通上传文件 | `.local-staging/public-uploads/` |
| 私有学习资源入口/存储 | `.local-staging/private-assets/ingress/`、`storage/` |
| 教材版本原件接收 | `.local-staging/private-assets/document-version-incoming/` |
| 教材版本原件暂存 | `.local-staging/private-assets/document-version-staging/` |
| 教材版本原件持久存储 | `.local-staging/private-assets/document-version-source/` |
| 后续每册批次产物 | `.local-staging/textbook-batches/<PDF哈希>/<批次>/`（运行时创建） |
| 数据库快照 | `.local-staging/snapshots/` |

这是 PostgreSQL 持久数据目录，不是单个 SQLite 数据库文件；不能复制此目录到运行中的生产库。数据库内容和 PDF 文件都要保留，只有库快照不保证原书文件已经同步。

worktree 的 `.local-staging` 可以是指向固定根的符号链接。判断同一环境使用解析后的物理路径（realpath），不要因配置文本含 worktree 就误认另一份库，也不能接受解析后确实不同的文件根。环境安装位置发生变更时先记录明确的新基准，不默认取当前工作目录。

2026-10-02本轮已授权接入真实本地main，其canonical钩子沿用独立运行私有根：`/private/tmp/xiangyang-main-integration-knowledge/.local-staging/private-assets/document-version-source`。此为本轮明确登记的当前运行来源根；固定55433数据库物理目录仍是主项目`.local-staging/postgres/data`。仅把数学34候选与两份已核hash的不可变原件精确复制到该根，预检冲突、保存复制回执，保留其他任务所有私有素材；不替换整根、不sync。主项目批次根保留原件、产物与历史证据。后续运行目录或快照变化必须重新登记及读验，不能默认跟随CWD。

### 每次导入前后的环境检查

1. 先读本地钩子状态，确认 3011/5181/3091 和 55433 的实际占用及环境使用方；已有服务可用就复用，不为调用 Skill 自动重启。
2. 查询连接实际返回的数据库名、地址、端口及 `data_directory`，应对应上表。核查配置时只打印目标身份，不能打印密码或完整 `.env`。
3. 检查上传、私有资源及教材 incoming/staging/source 根的 realpath 均落在固定根对应位置。worktree 同源链接通过检查；不同物理目录、另一测试库或日常生产配置则停止该次写入并报告差异。
4. 本地上传调用固定后端，教师页面固定由 5181 提供；批次记录包含本次实际运行代码版本与上述环境身份，避免“另一分支实现了、当前端口没加载”。
5. 导入后从同一库/API复读知识点正文和原书引用，再从固定复核入口打开。重启保留数据及原件；不得默认清库/改库名/换端口。
6. 云端上传使用当前正式发布配置查明并记录的目标数据库和原件存储，不把本地测试库当生产库，也不临时创造生产库。生产映射在批次中固定，变更必须有明确依据及范围授权。
7. 核对launchctl实际工作区、canonical钩子、快照身份与私有根；sync或运行目录切换会使旧环境验收证据失效，另存带时间戳读回，不覆盖历史。`verify-textbook-structure-local.ts --source-root <实际进程来源根>`仅只读核验55433、data_directory、当前绑定/哈希和34候选；不能用旧根通过冒充运行根通过。

单组件单测不构成完整环境部署。运行导入脚本前确认实际 DATABASE_URL 和来源存储配置来自 staging；不能让 dotenv 默认读日常 backend/.env。只读确认目标，不输出凭据或完整环境文件。

## 按阶段复用

| 阶段 | 当前可查入口 | 限制 |
| --- | --- | --- |
| 页级解析/OCR候选 | `backend/scripts/prepare-textbook-ocr-candidate.ts`、`build-verified-textbook-manifest.ts` | 先检查参数和候选语义；OCR/结构校验不是全文正确证明 |
| 历史本地 RAG JSONL | 本 Skill 的 `scripts/build_local_rag_manifest.py` | 仅生成 parsed-only 产物；不是 embedding/入库器，不生成教学知识点；其版面/公式转换须原书抽查 |
| 版本化导入 | `backend/scripts/import-verified-textbook.ts`、`VerifiedTextbookImportService` | 读取当前门禁和切换行为；不能假设支持 pending 隔离导入 |
| API首次导入 | `POST /api/knowledge-admin/:id/documents/verified-import` | 需认证及明确本册目标；检查是否已有同哈希根 |
| API定点修订 | 同一 `POST /api/knowledge-admin/:id/documents/verified-import`，multipart 额外传 `targetDocumentId` | 复用正确文档根，提交 source PDF 与完整 manifest；可能改变当前生效版本，不当作仅上架候选。当前控制器没有 verified-replace 路由 |
| 课程/课时绑定 | `POST /api/courses-admin/verified-textbook-bootstrap`、`CourseContentBindingService` | 当前实现依赖 ready 来源；课程创建不等于知识点正文已写入 |
| 知识点候选 | `backend/scripts/generate-textbook-knowledge-point-candidates.ts` | 参数 `--lesson-id`、`--model-alias`、`--output-file`；需明确启用门禁与已绑定课时；输出候选文件，不自动整册入库 |
| 题库关系与专项导入 | Prisma `Question`、`QuestionKnowledgePoint`；`CurriculumQuestionBankImportService` | 表支持多对多；此导入器限定三年级数学人教版/四类客观题，按课时首知识点归属，直接写已审核发布状态。不是七上数学分类/候选导入器，见 [内容角色合同](content-roles-and-questions.md) |
| 真实 RAG 检查 | `backend/scripts/run-textbook-rag-quality.js` | 阅读当前执行参数及本册用例；模拟报告不算线上验收 |
| 部署后总检查 | `scripts/textbook-deployment-verify.mjs`（若当前分支存在） | 默认计划；`--execute` 是部署后读验，不执行发布/导入/知识点生成；缺脚本不伪造命令 |

维护脚本/CLI 必须使用实际部署对应的依赖与配置；不依赖服务器不一定存在的全局 ts-node，不临时换其他 Node/模型掩盖失败。可复用已授权运行环境，新增依赖安装遵守当前任务范围。

## 待核实的集成能力

目前仓库不存在经本 Skill 验证的一键全流程执行器。整册知识点候选到精确正文/原文锚点的持久写入、候选隔离和各环境适配要按实际代码逐项检查。步骤缺失就标明缺口；已有产物继续交付，不把其他阶段的成功当该步骤通过。

数据库中的 `KnowledgePoint.description`、课时的小节 binding、文档 ready version 和 RAG chunk 是不同对象。要逐项复读，不能只看 KB parseStatus/embeddingStatus。

## 上传、代码发布与数据发布

默认新增/修订只更新教材数据，不走应用部署。首次导入使用 `verified-import`；修订传同一知识库下已核实的 `targetDocumentId`，不能用旧课程/文档 ID 猜目标。该入口当前要求原 PDF 和完整清单，不能假设支持只上传变化章节或只改元数据。相同原件可在阅读整理阶段复用；HTTP 是否仍需传 source 以实际控制器要求为准，不将“复用原件”写成“所有入口均不传 PDF”。

当前 `VerifiedTextbookImportService.normalizeManifest` 的正式/候选路径限定三年级数学、七/八年级数学与英语及上下册；`teacher_reviewable` 另有九年级受控 profile 和课程编辑权限。此为代码能力范围，调用前核对目标实际部署版本；语文、生物、地理等可先按通用 Agent 合同整理，但不能据此宣称在线导入已支持。`verified-rag-import` 只存清单作为来源，不保留原 PDF，不能用它替代约定需要原页访问的教材导入。

1. 本地验收后锁定原 PDF 和产物哈希，查询目标知识库/文档根/课程，准备备份和旧版引用。已确认的映射沿用，不重复询问；冲突只阻断相关绑定。
2. 源文件已在服务器且哈希一致时复用原件；首次缺原件才走授权上传。manifest-only/RAG-only 能否执行，以当前已部署控制器/CLI为准，不根据其他聊天猜测。
3. 通过版本化服务导入业务数据，读回知识点正文、课程来源和索引。生产不接收本地整库恢复；不复制本地主键；不手工改 current pointer。
4. 已有代码足够时直接使用现有业务导入入口；需要代码修改时先更新 Issue，用 `bash scripts/local-ci.sh` 默认自动规划实际受影响组件，再走 `scripts/verified-pr.sh` 与现有正式发布流程。
5. 发布入口不授予合并/部署权限。已有本批次授权有效时执行；缺授权时把精确目标、备份、产物和验证结果准备好供审阅。上传完成之后仍执行本批次目标环境验收。

## 教师结构候选的私有展示适配（关联 #984）

- `node backend/scripts/build-grade7-math-structure.js <r8清单> <输出JSON> [原PDF已渲染页前缀]`：复用已识别七上数学，保留原栏目和候选块/题目；1-4包含原页校对的修订与区域图，其余自动结果仍需校对。未命名讲解候选不等于原子知识点已完成。
- `ts-node --project backend/tsconfig.json backend/scripts/import-textbook-structure-candidates.ts --project-root <主项目固定根> --artifact <产物> --manifest <清单> --pdf <同版原件>` 默认干跑；`--section-code 1-4` 限定样例；写入需 `--apply --backup <新备份文件>`；仅允许固定本地数据库身份。`--rollback <该批备份>` 撤回已应用项并跳过尚未写入项，遇外部更改拒绝。覆盖已有不同候选需 `--expected-candidate-hash <现有文件SHA256>`。
- 保存到固定 `DOCUMENT_VERSION_SOURCE_ROOT/teacher-structure-candidates/<courseId>/<lessonId>.json`，目录700/文件600，原子文件替换、独立导入锁、文件hash与来源版本校验；由教材复核权限接口读取，不能从公共上传URL访问。
- **不能写入 `chapters.lesson_content`**：学生五步学习、来源版本和学习进度读取整个JSON，这会让待核候选进入学生模型/版本计算。此适配数据库写入数为0，原知识点description及人工记录均保留。
- 候选内容的OCR版本/清单hash、当前课程binding版本、原PDF登记与hash分别核验。候选原书接口为 `GET /courses-admin/textbook-reviews/points/:id/structured-source-file?expectedBatchId=...`；它先核既有教师/知识库权限、同KB原PDF登记、当前OCR版本和可信清单的source.sha256，再打开哈希校验的私有原件。
- 无独立课程binding的回顾节点不造占位知识点；保留全册产物并列为页面缺口。旧正文“通过”不核准结构候选，也不发布学生题库。
- 已登记整批更新可用 `--expected-current-backup <上批备份>` 对每个目标核对其 appliedHash，再生成本批新备份；部分失败撤回先校验全部目标，第三态冲突拒绝。空教学结构不得替换旧完整正文。同页回顾/复习先按原书栏目锚切分，章节导语不能并入上一节。具体来源及验收边界见 `docs/textbook-ingestion/2026-10-02-math-structured-private-review.md`。

### 整册数学来源政策编译（关联 #984）

七上数学本轮以 `backend/scripts/policies/grade7-math-wholebook/` 的完整逐页政策编译，原始r8及同PDF复用；入口 `backend/scripts/compile-grade7-math-wholebook.js <semantic-base> <manifest> <output> <figure-dir> [200dpi-page-root]`。政策含完整正文、同页归属覆盖、精确裁图、题干/子问/表/原解；不是摘要重OCR。核心知识点依据和逐题语义题型分别有独立映射。批次物理目录及续跑细节见 `docs/textbook-ingestion/2026-10-02-math-wholebook-private-review.md`。

无数据库课时的原书回顾保持独立教师私有侧车 `offline-<sectionCode>.json`，不造Chapter/KnowledgePoint。当前受控代码1-6/2-5/3-4/5-4；同课程当前绑定只作原件/版本锚，显式course_source_anchor，不代表该回顾已有小节绑定。教师API校验课程、KB权限、锚归属及当前来源；旧知识点审批与学生来源均不引用它。

固定私有导入器支持34绑定+4离线回顾原子文件CAS与备份，中断撤回识别已应用/未改/第三态。`--rollback-dry-run`只检查可恢复性，不能报告已实际撤回。`verify-textbook-structure-local.ts --source-root <actual-root> --semantic --wholebook`读回全部节点；实际运行源码/环境/数据库sync变化后必须重验。原页预览与真实裁图分别统计，原例/有原解活动/练习分别计数；缺原解或仅部分原解保持不可评分。


### 八上数学原书候选（关联 #993）

- 同册来源政策在 `backend/scripts/policies/grade8-math-wholebook/`，覆盖物理3–188的186正文页；33节点中18已有课时绑定、15为原书独立内容，不建立假课时。封面/版权未包含在188页原件，出版信息仅按现有登记，保留身份缺口。
- 编译入口：`node backend/scripts/compile-grade8-math-wholebook.js <version6规范页文本JSON> <候选JSON> <裁图目录> <200dpi整页PNG目录> <规范清单输出>`。裁图按原页区域无损保存；整页320px预览仅辅助对照，清晰原PDF另存。独立逐页政策、语义点及图文关系仍需人工确认。
- 导入沿用私有侧车入口，加 `--book grade8-math`；必须明确 `--source-root <实际运行私有根>`。默认七上行为保留；原子导入、CAS冲突检查、备份及撤回不改变数据库。八上可信模式 `sourceMode=registered_pdf` 要求同KB原PDF登记、当前ready内容版本的PDF哈希和实际绑定版本一致；规范清单单独校验并保存，不拿清单哈希冒称当前PDF来源哈希。
- 15独立节点由同册有效课时提供原书身份锚，保存 `bindingScope=course_source_anchor`，页面明确“本节点无课时绑定”，不将它称为该锚课时的内容。该册白名单与七上4回顾分开，不开放任意课程/路径。
- 例题原分析保留 `analysisBlockKeys`，原解保留 `solutionBlockKeys`；原书留空证明保持 `original_partial`，不因存在解答段落就提升为完整解。※选做父题和仅子问选做分别保存。跨节旧图保持实际原物理页，不重挂为当前页。
- 读验入口：`ts-node --project backend/tsconfig.json backend/scripts/verify-textbook-structure-local.ts --book grade8-math --source-root <实际运行根>`，验证33私有候选、18原绑定PDF可读、15独立节点及原页、零共享正文写入；这是service专项，不能代替固定5181真实浏览器验收。完整证据和当前状态保留在本册固定批次与 `docs/textbook-ingestion/2026-10-02-grade8-math-wholebook-private-review.md`。
