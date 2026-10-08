# Issue #984 九年级代码验收执行证据

本包保存真实执行输出的小型摘录和原始页面截图，供固定 Git 快照中的独立审查直接读取。它是 **AC-01、AC-02、AC-03 代码验收证据**，不生成、修改或替代 `local-ci` 发布证明；不证明教材已经进入生产库或完成 R-01～R-03。

## 版本与来源

- 正式执行提交：`2091a1edfd9480ceabac7b25362e23c3ee93ea2e`，代码树 `12122a25020c3b8b1a3d2d3816d4fc520f282505`。
- 命令：`bash scripts/local-ci.sh` 默认自动部分分流；组件 `backend,frontend`，可信基线 `9202bb4605a5ba3f8d9044edc3fc74c8f500e4ac`。原运行目录 `.runtime/local-ci/20261008-131053-64133`。
- 本包最终 20 张 PNG 捕获于 `2091a1edfd9480ceabac7b25362e23c3ee93ea2e` 的专项独立执行，原目录 `/private/tmp/grade9-textbook-ui-evidence-2091a1ed`，原报告时间 `2026-10-08T05:41:56.163Z`。PNG 逐字节复制，没有裁剪或改动像素。
- `2091` 正式前端执行专项 non-SKIP PASS；另一次 `2091` 专项独立执行实际 1/1 PASS、0 skipped，总 10.312 秒、单项 10.200 秒，并直接生成本包最终 PNG。完整独立日志见 [vue-grade9-standalone-2091.tap.txt](logs/vue-grade9-standalone-2091.tap.txt)。
- [provenance.json](provenance.json) 记录原始日志 SHA-256、准确摘录行号、执行 SHA、测试与页面源码 Git blob/SHA-256，以及 `9202` 和 `2091` 的源码逐字节一致性。原日志未整份提交，避免夹带无关输出。
- [artifact-index.json](artifact-index.json) 覆盖本包各文件的大小与 SHA-256；[ui-checks-2091.json](ui-checks-2091.json) 保留 20 个实际检查结果、移动导航行为和 PNG 哈希，仅将路径改为相对路径并追加来源/字节量。

## PostgreSQL 真实提交/回滚专项

测试源码：`backend/test/grade9-teacher-reviewable-sync.postgres.integration.spec.ts`。使用隔离的真实 PostgreSQL、真实 Prisma、编译器、materializer、`DocumentVersioningService.promoteDocument` 和真实课程同步服务。正文、存储及解析结果为 synthetic fixture；从本地两本固定识别清单读取来源身份、卷别和目录元数据，不对真实原书 PDF、OCR 质量或生产数据作验收。

测试以独立 observer Prisma client 读取结果：真实同步后注入异常，核对候选仍 building、旧版本 ready、候选绑定为零、旧绑定有效；`visibleState` 深比较文档根指针/投影、知识库、课程树/锚点、绑定历史、幂等收据计数及审计计数。随后重试同一候选，仅重试成功后版本指针与课程绑定切换。每个课时 active 绑定唯一，锚点指向真实候选 versionRef。没有人工 SAVEPOINT 或在失败后手动恢复数据库。

| 固定范围 | 异常回滚 | 重试成功 |
| --- | --- | --- |
| 数学 KB70 / course78，30 课时 | 旧版本 `document-version:701:1` ready；旧 active 30；候选 `document-version:701:2` building、绑定 0 | 候选 active 30；旧 retired 30；根 currentReadyVersionId=2 |
| 英语 KB73 / course81，20 课时 | 旧版本 `document-version:731:1` ready；旧 active 20；候选 `document-version:731:2` building、绑定 0 | 候选 active 20；旧 retired 20；根 currentReadyVersionId=4 |

以上 ID 和 versionRef 都是隔离数据库测试数据，不是生产教材引用。完整专项 JSON/TAP 连续输出见 [postgres-grade9-2091.tap.txt](logs/postgres-grade9-2091.tap.txt)，实际 PASS、1.429 秒，未跳过。

## 真实 Vue 页面五宽度专项

测试源码：`frontend/test/grade9-textbook-review.browser.integration.spec.mjs`。真实 Chrome 加载 Vite 服务中的当前 Vue 页面，业务 API 由安全 fixture 拦截。测试没有上传生产文件、调用真实 AI 或写入生产库。English fixture 展示名写作“九年级上册英语”；实际部署范围是 **九年级全一册英语**，两者不得混同。

每个宽度 `320,390,430,1024,1440` 分别检查 KB70/KB73 的 PDF 与识别清单选择按钮、两者都选择后导入可用，以及 course78/course81 普通正文分支中的“待人工复核 · 教材可调用 · 不自动评分”。20 个页面检查均无文档横向溢出。手机上实际打开菜单，再用可见关闭按钮（Enter）关闭导航后检查及截图。

本专项位于 **frontend 阶段**，并非单独的 core-learning browser 阶段。正式 `2091` 的专项实际 PASS、19.270 秒，见 [vue-grade9-2091.tap.txt](logs/vue-grade9-2091.tap.txt)；最终截图来自另一场 `2091` 专项独立执行，1/1 PASS、0 skipped，总 10.312 秒，见 [完整原始日志](logs/vue-grade9-standalone-2091.tap.txt)。基线 `9202` 的专项历史输出仍另存 [vue-grade9-9202.tap.txt](logs/vue-grade9-9202.tap.txt)，20.920 秒；它不对应本包最终 PNG。

| 页面 | 320 | 390 | 430 | 1024 | 1440 |
| --- | --- | --- | --- | --- | --- |
| KB70 数学导入 | [PNG](visuals/kb-70-320.png) | [PNG](visuals/kb-70-390.png) | [PNG](visuals/kb-70-430.png) | [PNG](visuals/kb-70-1024.png) | [PNG](visuals/kb-70-1440.png) |
| KB73 英语导入 | [PNG](visuals/kb-73-320.png) | [PNG](visuals/kb-73-390.png) | [PNG](visuals/kb-73-430.png) | [PNG](visuals/kb-73-1024.png) | [PNG](visuals/kb-73-1440.png) |
| course78 数学复核 | [PNG](visuals/course-78-320.png) | [PNG](visuals/course-78-390.png) | [PNG](visuals/course-78-430.png) | [PNG](visuals/course-78-1024.png) | [PNG](visuals/course-78-1440.png) |
| course81 英语复核 | [PNG](visuals/course-81-320.png) | [PNG](visuals/course-81-390.png) | [PNG](visuals/course-81-430.png) | [PNG](visuals/course-81-1024.png) | [PNG](visuals/course-81-1440.png) |

## Stale ready 重放的真实 PostgreSQL 补丁检查

实际执行工作目录为 stable worktree 根；命令由修复 agent 实际执行报告提供：

```sh
LOCAL_CI_TEST_FILES='["test/grade9-teacher-reviewable-sync.postgres.integration.spec.ts"]' bash scripts/test-with-isolated-postgres.sh --database-only
```

完整日志 SHA-256：`1cb4c37c0b783671652b3639614a2d2bff52bdd4ec10db496cd06ada3861a162`。

[postgres-stale-ready-replay-2091-plus-patch.tap.txt](logs/postgres-stale-ready-replay-2091-plus-patch.tap.txt) 为完整原始小日志，1/1 PASS、0 skipped，单项 0.994 秒、总 3.319 秒。执行身份是 **2091 提交之上的三个尚未提交工作文件**，不是前述正式 2091 CI。源码身份见 [patch-source-identity.json](patch-source-identity.json)：三文件执行时 SHA-256、Git blob、基线 SHA-256 及完整三文件差异 SHA-256；未猜测新的提交 SHA。

数学与英语都先验证原回滚/重试路径，再成功晋升 generation 3，随后重放仍为 ready 的 generation 2。两本均输出 `stale-ready-replay-rejected`、`visibleStateUnchanged:true`，active 绑定分别保持 30/20；旧 ready 版本不重新写回锚点。数学重放 `document-version:701:2`、当前 `document-version:701:3`；英语重放 `document-version:731:2`、当前 `document-version:731:3`。这些仍为隔离测试数据。异常路径采用独立 observer 读回可见数据库状态，不是 mock 成功。三文件正式门禁需在提交后另行运行并生成证明；本日志不能替代该步骤。

## 正式检查的实际汇总及限制

[默认部分计划](logs/ci-plan-2091.json) 与 [完整阶段结果摘要](logs/ci-summary-2091.txt) 均原样保存：各计划阶段 PASS。后端主 TAP 2863 tests、2797 pass、0 fail、66 skipped；独立数据库补充 TAP 38 pass、0 fail、0 skipped。前端 TAP 1005 tests、663 pass、0 fail、342 skipped。单独 core-learning browser TAP 301 pass、0 fail、0 skipped。各汇总为原日志连续摘录，见 `logs/*summary*.tap.txt`；跳过数保留，不把它们计作通过。

本包没有凭据、环境变量值、原书、识别清单正文或学生数据。生产教材上传、真实教师页面/PDF、AI 教练问答引用、生产绑定和题库读回尚需另附 R-01～R-03 证据。普通正文锚点与 fixture 截图不构成整本知识点/公式/图片识别质量验收。

## 生产上传 multipart 修复的实际执行输出

执行提交 `d44df26d5bc37e77cf08971263a15ee78a595498`；命令 `bash scripts/local-ci.sh`，默认自动前端部分 CI，基线 `1daaf097c737a48226db7c0993c2ab2bc6c92a17`。运行目录 `.runtime/local-ci/20261008-154448-8350`。frontend、frontend-build、browser 均 PASS，前端 664 pass、0 fail、342 skipped；独立 browser 301/301、0 skipped。后续证据文件改动不改变该执行源码。

实际执行源码 SHA-256：

- `frontend/src/views/admin/KnowledgeBase.vue`：`68d6abfcd2b005dce9ca0045e632c22cfb8b58cdcd297f932279e1ba3ef3b1d9`。
- `frontend/test/knowledge-detail-ownership.spec.mjs`：`a92d14d8a6ff4347cb829c93e83b472652c4d62433ffaf50451e203dae69109c`。

下列 TAP 为上述正式执行 `frontend.log` 第 1908–1913 行的逐字节连续摘录，完整日志 SHA-256 `2082956f824f90aeb4989cd79c7e72bf665ccbb50b7e307eff953d41db1dba54`：

```text
# Subtest: reviewable import sends PDF and manifest bytes as multipart despite the shared JSON default
ok 317 - reviewable import sends PDF and manifest bytes as multipart despite the shared JSON default
  ---
  duration_ms: 61.095542
  type: 'test'
  ...
```

该用例执行页面真实提交函数，真实 Axios 保留共享 JSON 默认配置，向临时回环 HTTP 服务发送真实 FormData，核对 multipart boundary、source.pdf 与 manifest.json 文件名及原始字节、teacher_reviewable 模式，并检查页面成功回执。修复前同一用例实际收到 application/json 而失败；清除本请求的 JSON Content-Type 后通过。使用 synthetic 文件，不证明生产原书上传、OCR 质量或真实 AI；R-01～R-03 仍待生产导入后执行。

## 生产系统占位误判修复：实际执行证据

生产部署 `2acc2765ba36cfd8ea88b44ee98f4600da9890bb` 后，KB70 原书导入实际返回 HTTP409「待复核教材课程目录不符合原书范围」。生产课程78只读返回 unit926/lesson927，其中 lesson.content 与 `staged-textbook-course-bootstrap.ts` 的系统 fallback 正文逐字相同，lessonContent 为 null。原保护要求所有 content 为空，误拒绝该系统占位。本补丁只识别 lesson 上这一段精确系统文字；教师改动、单元正文、结构化正文及原有题目/子知识点/复核/binding 限制继续拒绝覆盖。

执行身份：基线 `2acc2765ba36cfd8ea88b44ee98f4600da9890bb` 上未提交的以下3个文件，未猜测后续提交 SHA。实际源码 SHA-256：

- `backend/src/knowledge-admin/grade9-teacher-reviewable-course-sync.service.ts`：`1034ec69adbac4a9fa9b9c1de921251d70a843a6b1b158dd48cf7b970aa2c452`。
- `backend/test/verified-textbook-import.service.spec.ts`：`c8836b6e359921194af938229318656dd8c489006eaea9d119e6a14a27e39622`。
- `backend/test/grade9-teacher-reviewable-sync.postgres.integration.spec.ts`：`7f1b7cca0e0be7d906a6e80e64dd6404c068720f1244edb1879e7710ec64ff79`。

真实隔离 PostgreSQL 命令：

```sh
LOCAL_CI_TEST_FILES='["test/grade9-teacher-reviewable-sync.postgres.integration.spec.ts"]' bash scripts/test-with-isolated-postgres.sh --database-only
```

以下为完整原始 PG TAP，来源 `/private/tmp/grade9-placeholder-fix-20261008.tap.txt`，SHA-256 `49975ffe769f391ff1ba2b69d50471e6918f8da6ce1d3b41aea78c64f4035451`：

```text
TAP version 13
# {"suite":"grade9-teacher-reviewable-sync","phase":"rollback","subject":"math","oldVersionRef":"document-version:701:1","candidateVersionRef":"document-version:701:2","oldStatus":"ready","candidateStatus":"building","activeOldBindings":30,"candidateBindings":0}
# {"suite":"grade9-teacher-reviewable-sync","phase":"retry","subject":"math","oldVersionRef":"document-version:701:1","candidateVersionRef":"document-version:701:2","rootCurrentReadyVersionId":2,"activeCandidateBindings":30,"retiredOldBindings":30}
# {"suite":"grade9-teacher-reviewable-sync","phase":"stale-ready-replay-rejected","subject":"math","replayVersionRef":"document-version:701:2","currentVersionRef":"document-version:701:3","replayStatus":"ready","activeBindingsUnchanged":30,"visibleStateUnchanged":true}
# {"suite":"grade9-teacher-reviewable-sync","phase":"rollback","subject":"english","oldVersionRef":"document-version:731:1","candidateVersionRef":"document-version:731:2","oldStatus":"ready","candidateStatus":"building","activeOldBindings":20,"candidateBindings":0}
# {"suite":"grade9-teacher-reviewable-sync","phase":"retry","subject":"english","oldVersionRef":"document-version:731:1","candidateVersionRef":"document-version:731:2","rootCurrentReadyVersionId":5,"activeCandidateBindings":20,"retiredOldBindings":20}
# {"suite":"grade9-teacher-reviewable-sync","phase":"stale-ready-replay-rejected","subject":"english","replayVersionRef":"document-version:731:2","currentVersionRef":"document-version:731:3","replayStatus":"ready","activeBindingsUnchanged":20,"visibleStateUnchanged":true}
# Subtest: PostgreSQL: Grade 9 reviewed math and English promotion rolls back course synchronization atomically and switches only on retry
ok 1 - PostgreSQL: Grade 9 reviewed math and English promotion rolls back course synchronization atomically and switches only on retry
  ---
  duration_ms: 2334.894542
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 6897.257083
```

该执行以实际系统 fallback 正文初始化数学/英语课程占位，验证真实晋升、异常回滚、重试及旧 ready 重放保护。1/1 PASS、0 skipped；固定合成正文与隔离数据库，不代表生产已入库或真实 OCR/AI 质量通过。正式受影响组件 CI 在提交后另行生成；R-01～R-03 仍未完成。

同一源码的最小导入单测实际命令：`cd backend && node --test --require ts-node/register test/verified-textbook-import.service.spec.ts`。27/27 PASS、0 skipped。以下为完整原始输出，来源 `/private/tmp/grade9-placeholder-unit-20261008.tap.txt`，SHA-256 `729fd9a41a205a9ff7ec7587f18e214e58a1bfca3f3185c5607aa92ffa039b49`：

```text
TAP version 13
# Subtest: verified textbook import requires every physical page to be reviewed
ok 1 - verified textbook import requires every physical page to be reviewed
  ---
  duration_ms: 0.803292
  type: 'test'
  ...
# Subtest: verified textbook import rejects a failed physical page
ok 2 - verified textbook import rejects a failed physical page
  ---
  duration_ms: 0.129042
  type: 'test'
  ...
# Subtest: verified math textbook requires an independent formula review for formula risk pages
ok 3 - verified math textbook requires an independent formula review for formula risk pages
  ---
  duration_ms: 0.3245
  type: 'test'
  ...
# Subtest: verified math textbook rejects a formula review with failures
ok 4 - verified math textbook rejects a formula review with failures
  ---
  duration_ms: 0.059875
  type: 'test'
  ...
# Subtest: grade 3 math textbook requires a reviewed outline and preserves it for compilation
ok 5 - grade 3 math textbook requires a reviewed outline and preserves it for compilation
  ---
  duration_ms: 0.44075
  type: 'test'
  ...
# Subtest: candidate textbook accepts a pending manifest only in candidate mode
ok 6 - candidate textbook accepts a pending manifest only in candidate mode
  ---
  duration_ms: 0.056333
  type: 'test'
  ...
# Subtest: Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
ok 7 - Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
  ---
  duration_ms: 0.184875
  type: 'test'
  ...
# Subtest: Grade 9 upper math can remain teacher-reviewable while the textbook source is usable
ok 8 - Grade 9 upper math can remain teacher-reviewable while the textbook source is usable
  ---
  duration_ms: 0.19075
  type: 'test'
  ...
# Subtest: teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
ok 9 - teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
  ---
  duration_ms: 0.418042
  type: 'test'
  ...
# Subtest: teacher-reviewable HTTP import requires course editing before calling any importer
ok 10 - teacher-reviewable HTTP import requires course editing before calling any importer
  ---
  duration_ms: 0.339792
  type: 'test'
  ...
# Subtest: Grade 9 rejects a count-matching but altered source directory before reading the course
ok 11 - Grade 9 rejects a count-matching but altered source directory before reading the course
  ---
  duration_ms: 0.3665
  type: 'test'
  ...
# Subtest: Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
ok 12 - Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
  ---
  duration_ms: 0.198917
  type: 'test'
  ...
# Subtest: Grade 9 accepts the exact system fallback lesson content before promotion
ok 13 - Grade 9 accepts the exact system fallback lesson content before promotion
  ---
  duration_ms: 0.091208
  type: 'test'
  ...
# Subtest: Grade 9 preserves changed or teacher-authored placeholder content
ok 14 - Grade 9 preserves changed or teacher-authored placeholder content
  ---
  duration_ms: 0.313709
  type: 'test'
  ...
# Subtest: Grade 9 refuses source page and chapter range drift with unchanged directory titles
ok 15 - Grade 9 refuses source page and chapter range drift with unchanged directory titles
  ---
  duration_ms: 0.302625
  type: 'test'
  ...
# Subtest: Grade 9 verifies existing binding source and precise section even without knowledge points
ok 16 - Grade 9 verifies existing binding source and precise section even without knowledge points
  ---
  duration_ms: 0.851459
  type: 'test'
  ...
# Subtest: Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
ok 17 - Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
  ---
  duration_ms: 0.226
  type: 'test'
  ...
# Subtest: teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
ok 18 - teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
  ---
  duration_ms: 5.76425
  type: 'test'
  ...
# Subtest: Grade 9 math anchors follow unit order before each unit lesson order
ok 19 - Grade 9 math anchors follow unit order before each unit lesson order
  ---
  duration_ms: 0.350334
  type: 'test'
  ...
# Subtest: Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
ok 20 - Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
  ---
  duration_ms: 0.460708
  type: 'test'
  ...
# Subtest: Grade 9 validates both knowledge-base and course grade and subject codes
ok 21 - Grade 9 validates both knowledge-base and course grade and subject codes
  ---
  duration_ms: 0.223708
  type: 'test'
  ...
# Subtest: candidate textbook keeps a reviewer-supplied outline for RAG compilation
ok 22 - candidate textbook keeps a reviewer-supplied outline for RAG compilation
  ---
  duration_ms: 0.938083
  type: 'test'
  ...
# Subtest: page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
ok 23 - page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
  ---
  duration_ms: 1.18475
  type: 'test'
  ...
# Subtest: candidate textbook rejects an active knowledge base before reading files
ok 24 - candidate textbook rejects an active knowledge base before reading files
  ---
  duration_ms: 0.162583
  type: 'test'
  ...
# Subtest: RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
ok 25 - RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
  ---
  duration_ms: 1.070416
  type: 'test'
  ...
# Subtest: RAG-only import derives a reviewed outline from page section paths when one is absent
ok 26 - RAG-only import derives a reviewed outline from page section paths when one is absent
  ---
  duration_ms: 0.807166
  type: 'test'
  ...
# Subtest: reviewed manifest splits same-page sections before RAG compilation
ok 27 - reviewed manifest splits same-page sections before RAG compilation
  ---
  duration_ms: 0.770167
  type: 'test'
  ...
1..27
# tests 27
# suites 0
# pass 27
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3565.487292
```
