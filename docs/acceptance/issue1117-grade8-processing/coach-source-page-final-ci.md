# AC-20 正式部分 CI 证明

- 精确身份：

```text
9459ca7aa336ac5317a0d89a61abac8cc8a53354
5d9fb4ea65c44e6309f9f8124321cec54007dda8
5b55054c0f6fe87166002eb39b76ea5f0105995a
```

- 命令：`bash scripts/local-ci.sh --partial backend --reason "Issue #1117 AC-20 final head binding after documentation evidence and acceptance split"`
- 报告目录：`.runtime/local-ci/20261027-052857-92997/`
- 原始计划：

```json
{"scope":"partial","components":["backend"],"base":"9459ca7aa336ac5317a0d89a61abac8cc8a53354","source":"local","files":[],"reason":"Issue #1117 AC-20 final head binding after documentation evidence and acceptance split","explicitSelection":true}
```

- 原始摘要：

```text
PASS repository-safety (9s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS install-services-pi-report (0s)
PASS pi-report (0s)
PASS prisma (2s)
PASS photo-study-migration (32s)
PASS backend (428s)
PASS test-center-postgres (5s)
PASS rag-tests (2s)
PASS rag-cases (0s)
PASS backend-build (0s)
```

- 原始日志 SHA-256：

```text
8fd1195050ae101b4f32053cb800e5dba4495dfb53635c63644bb6f7ff4c3106  .runtime/local-ci/20261027-052857-92997/plan.json
fa909169089c4b9a177ea21b200e28406f21f647e05530709589c101d6266087  .runtime/local-ci/20261027-052857-92997/summary.txt
e0e638169307608daacb26aecfc9b30103de5159a67747a9177f0914b40ad641  .runtime/local-ci/20261027-052857-92997/backend.log
259e7d0e891e95043f1887c30565897082571a1101bc94ff61d150d22dd6846d  .runtime/local-ci/20261027-052857-92997/backend-build.log
a89b03253d55d88778e840dcc776a119ffd6b5c0417e597a72fdd1739842c896  .runtime/local-ci/20261027-052857-92997/test-center-postgres.log
208f4c388d11ec80e2f959e530dd377a574a9f28e4052652df92cb7cf749ae50  .runtime/local-ci/20261027-052857-92997/rag-tests.log
bed60c6e6207586d6abbf3d4b07bef0f5bbd426a0b6a5a638581afd79e0d89a6  .runtime/local-ci/20261027-052857-92997/rag-cases.log
```

## 代码树绑定

实现提交 `1620b89758cdb9b6f6bc695742abdf528669c18e` 到 CI 候选 `9459ca7aa336ac5317a0d89a61abac8cc8a53354` 之间只有下列验收文档变化，没有业务代码或测试变化：

```text
M docs/acceptance/issue1117-grade8-processing/coach-source-page-context-20261027.md
A docs/acceptance/issue1117-grade8-processing/coach-source-page-final-ci.md
A docs/acceptance/issue1117-grade8-processing/coach-source-page-postgres.green.tap.md
A docs/acceptance/issue1117-grade8-processing/coach-source-page-unit.green.tap.md
A docs/acceptance/issue1117-grade8-processing/coach-source-page-unit.red.tap.md
M docs/specs/2026-10-26-grade8-textbook-processing.md
```

CI 候选的受测代码与测试 blob 为：

```text
95c4b59a27c0c6377f06ca3d0494016cae60de64  backend/src/student/student-coach-agent.ts
9e960ef003061edfe9abe23ad52404d5081c13ca  backend/src/student/student.service.ts
c80b80be504a0f44a0d55c7b7f9b5948a5dbec54  backend/test/coach-agent-owner.spec.ts
e395ba59a124631be378f6527348c8e88e4393b1  backend/test/coach-agent.postgres.integration.spec.ts
```

正式入口在上述精确候选上显式运行 backend 部分范围；未运行无关 frontend、OCR 或 gateway 全量。此证明文件之后的候选变化仅允许是本文件的证据更新，独立审查以固定差异再次核对上述四个 blob；若任一代码或测试 blob 变化，本证明失效并须重跑。runtime 日志不进 Git，哈希与原始计划/摘要绑定本次本机证明；AC-20 的可审查原始目标红绿和隔离 PostgreSQL TAP 分别保存在同目录其他三个 Markdown 文件。
