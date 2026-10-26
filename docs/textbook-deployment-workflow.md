# 已识别教材的部署与上线验收

关联 #951、#937。本流程从**服务器已有 PDF 和已产出的 manifest** 开始；不运行 OCR、目录重建或知识点抽取。历史八上试点曾记录 KB 56、Doc 392、Course 58；它们不是生产默认值。本册及其他教材都须从目标环境核对实际 ID、版本和原件，不从历史快照复制。

## 先区分内容实跑与代码发布

教材整理或纠错先走[项目教材 Skill](../skills/xiangyang-textbook-rag-ingestion/SKILL.md)。只运行本地内容编译、导出题目 JSON 或阅读预览时，不发布应用、不导入生产、不等待代码 PR；发现真实代码缺陷才修复并验证受影响代码。现有目标服务能力足够时，获授权的数据更新直接走版本化导入，不因教材新增或修改而重新部署应用。

历史 KB/Doc/Course 数字与临时工作树路径只作线索；本次运行固定原件哈希、规范正文、实际文件根和新输出目录。八上本地实跑与续跑入口见[整册候选记录](textbook-ingestion/2026-10-02-grade8-math-wholebook-private-review.md#2026-10-26-固定原件的本地复跑)。本地生成 JSON 不代表已经入库、建立向量或可被线上 AI 教练调用。

## 获准上线时的执行顺序

1. **仅在目标能力有代码缺口时发布代码**：按 `scripts/verified-pr.sh` 和当前正式发布入口的现有门禁，发布精确 main SHA。保存该 SHA、真实 local-CI 证明、发布回执和生产备份路径。已有代码满足内容导入要求时跳过此步；代码发布失败不能拿旧代码报告算新 SHA 通过。
2. **确认数据目标**：在生产服务器核对原 PDF 与 manifest 的 SHA-256、目标知识库/文档根/课程归属、当前 ready version ref、现有备份。八上数学原 PDF SHA-256 为 `aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7`，188 页。源文件哈希、目标 ID 或备份不符即停止；不再上传原件或新建文档根。
3. **版本化导入**：在服务器的已发布后端目录，使用现有 `node dist/knowledge-admin/verified-textbook-import.cli.js --knowledge-base-id <已核实目标KB> --target-document-id <同册PDF文档根> --source <服务器现有PDF路径> --manifest <服务器现有manifest路径>`。保留返回的 command/version ref；相同输入重跑应复用版本。不要用 SQL 改 current pointer，也不要恢复 staging 整库覆盖生产。

### 已归档原书的结构化快速入库

对已完成 Agent 逐页阅读的教材，使用受认证的 `POST /knowledge-admin/:kbId/source-bundles/:bundleRef/verified-textbook-import`，提交 `manifest`、`bookPackage` 和 `questionCards` 三个 JSON；`sourceKnowledgeBaseId` 仅在原 PDF 归档于另一知识库时填写。服务端在同年级、学科一致且已填教材目录不冲突时，从 immutable archive 中以 manifest SHA 唯一提取 PDF，不重新上传原书。它拒绝缺失任一结构文件、结构包要求的逐页原文不一致、题卡/知识点/图形引用无效或多份 PDF 命中；成功后仍走同一版本化质量、向量和检索校验，返回 `building` 不等于已可供学生或 AI 教练使用。题卡会持久化在版本内，但待人工语义复核前不进入通用 RAG、不写公开题库或评分。

使用下面的本地命令提交，避免手工拼 multipart 请求，也不重跑识别或上传原 PDF。`knowledge-base-id`、`bundle-ref` 和可选的 `source-knowledge-base-id` 必须先从目标服务器实际读回；不要套用其他教材的历史 ID。令牌只从环境变量读取，命令回执只输出状态、目标和版本引用，不输出令牌或教材正文。

```bash
XIANGYANG_TEXTBOOK_IMPORT_TOKEN='…' \
node scripts/import-verified-textbook-from-source-bundle.mjs \
  --base-url https://xiangyang.rippa.com \
  --knowledge-base-id <目标知识库ID> \
  --source-knowledge-base-id <原书归档知识库ID> \
  --bundle-ref <服务器资料包引用> \
  --package-dir /absolute/path/to/structured-rag-v17-visual-source-checked
```

可先加 `--validate-only` 仅校验三份 JSON 的身份、页数、来源 SHA 和文件哈希。正式提交返回 `building` 时，表示版本化写入已受理、向量与 RAG 编译仍在后台运行；随后必须从管理读侧确认 `ready` 版本，再执行本册真实 RAG、阅读页和人工复核。
4. **计划与自动验收**：先运行 `node scripts/textbook-deployment-verify.mjs --config <批次配置.json> --cases <本册Benchmark.json>`；默认只校验合同并输出五段工作流计划，**不访问生产、不运行用例**。实际发布后，在能访问服务器原件的发布主机上，使用 `XIANGYANG_ACCEPTANCE_ADMIN_TOKEN` 与 `XIANGYANG_ACCEPTANCE_TOKEN` 环境变量提供验收账号，显式运行 `node scripts/textbook-deployment-verify.mjs --config <批次配置.json> --cases <本册Benchmark.json> --execute --report <报告.json>`。执行时才校验服务器文件、健康、教师复核 API 与真实学生 RAG；缺少凭据或本册用例时失败关闭。脚本只做发布后读验，不触发识别或重复导入。配置结构可参考 [批次样例](textbook-deployment-grade8-math.example.json)，Benchmark 合同见 [独立标准](textbook-deployment-benchmark.md)。
5. **浏览器复核**：管理员实际打开 `/teacher/textbook-knowledge-review`，选定试点，抽查首/中/末小节完整正文、原 PDF 页和刷新后状态；学生实际打开问答页并点击来源。将截图/录屏或验收记录关联到 Issue #937。脚本的 API 检查不能替代浏览器和人工内容判断；在这两项证据缺失时只标记“候选已上架”，不标记“完整验收”。

批次配置用 `expectedCodeSha` 记录预期部署提交。报告分开记录 `expectedCodeSha` 与 `observedCodeSha`，配置 SHA 或 Actions run URL 不能作为正在运行的代码证明。当前系统没有供本脚本核验运行提交的版本 API 或可信部署回执读侧，`observedCodeSha` 保持 null，`checks.deploymentCode` 为 `NOT_VERIFIED`；即使其他 API 模拟检查全部通过，也只记录 `API_CHECKS_PASSED_CODE_NOT_VERIFIED_BROWSER_PENDING`，CLI 仍非零退出，不宣称完整 API 验收。浏览器/人工状态继续为 `NOT_VERIFIED`。

教材身份还需来自实际检索、引用与 PDF 响应，缺字段时失败关闭；当前学生接口的具体证据缺口见 [Benchmark 合同](textbook-deployment-benchmark.md)。教师 PDF 读取现有实际版本头并核验完整字节哈希。此修复不增加生产读侧、不执行真实教材、导入或发布。

## 上线效果门槛

| 阶段 | 必须成立 | 不可替代的证据 |
| --- | --- | --- |
| 代码已发布 | 精确 SHA、signed local-CI、Actions 成功、健康检查、备份可定位 | 发布 run 和备份路径 |
| 教材候选已上架 | 同一本 PDF/同一个 Doc 根，目标 ready version 与 manifest 一致，18 个小节候选有正文和唯一可打开的原书来源 | 版本化导入回执、教师 API 逐条结果 |
| 学生检索已验证 | 至少 6 类覆盖首/中/末章、公式/例题、跨书混淆和无依据拒答的真实问答；关键事实、召回、目标文档引用和 PDF 访问全部通过 | 本批次报告 `studentRag` 为 PASS，保留逐题结果；不能只看平均分 |
| 浏览器路径已验证 | 教师选书、正文、来源 PDF、状态刷新，以及学生问答来源点击能实际完成 | 人工浏览器记录 |
| 人工审核通过 | 审核员逐知识点确认正文和原书绑定 | 页面审核记录；不由部署脚本代填 |

任一阶段失败，只记录该阶段真实状态并停止宣称下一阶段完成。若切换后质量不达标，保留新旧 version ref、备份和失败报告，由发布负责人按已核对的旧代码/备份恢复方案处置；当前没有专用的一键 version pointer 回退 API，不能声称自动回滚。禁止删除原 PDF 或直接覆盖旧块。`ready`、18/18、HTTP 200 仅是必要条件，不能代表真实学生 RAG 或人工审核通过。

当前八上数学曾达到“候选已上架”，但未取得真实学生 RAG 和浏览器链路的通过证据；语义向量为 0 时尤其不能标记“学生检索已验证”。

本轮只实现并用模拟数据测试工作流与 Benchmark 合同；不运行任何真实教材案例，也不执行生产导入。部署及在线验收留待阿磊使用新的本册用例执行。
