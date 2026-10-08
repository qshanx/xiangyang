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
