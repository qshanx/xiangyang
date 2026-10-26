# AC-20 正式部分 CI 证明

- 精确身份：

```text
1620b89758cdb9b6f6bc695742abdf528669c18e
69c968a850dfae9f468366f1aa38a39fca2803ca
5b55054c0f6fe87166002eb39b76ea5f0105995a
```

- 命令：`bash scripts/local-ci.sh`
- 报告目录：`.runtime/local-ci/20261027-050537-40307/`
- 原始计划：

```json
{"scope":"backend","components":["backend"],"base":"5b55054c0f6fe87166002eb39b76ea5f0105995a","source":"local","files":["PROJECT_LOG.md","PROJECT_STATUS.md","backend/src/student/student-coach-agent.ts","backend/src/student/student.service.ts","backend/test/coach-agent-owner.spec.ts","backend/test/coach-agent.postgres.integration.spec.ts","docs/acceptance/issue1117-grade8-processing/coach-source-page-context-20261027.md","docs/specs/2026-10-26-grade8-textbook-processing.md"]}
```

- 原始摘要：

```text
PASS repository-safety (8s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS install-services-pi-report (1s)
PASS pi-report (0s)
PASS prisma (3s)
PASS photo-study-migration (31s)
PASS backend (424s)
PASS test-center-postgres (5s)
PASS rag-tests (2s)
PASS rag-cases (0s)
PASS backend-build (10s)
```

- 原始日志 SHA-256：

```text
14bd9c265d35db226e60d72e46c7ebf9a9b3f6bb52d5e6333a79fbf149ae575a  .runtime/local-ci/20261027-050537-40307/plan.json
6340dd50c2413d06a8f35555a9c210c6edde5085857c1636adf6b6fd40e14fdf  .runtime/local-ci/20261027-050537-40307/summary.txt
e9640b4547652c5aa19f4256b7065ff9f8a3598d0d278accd35325d55bdab072  .runtime/local-ci/20261027-050537-40307/backend.log
c0f4c9af72b4c626ef6a7cda8d44216fa62e89a2504a6c0d1544dc4f1f9b46e9  .runtime/local-ci/20261027-050537-40307/backend-build.log
4ac9cd91ec4636cd9f18405de0152a4be8e48d3065f34d27b7e90c85aec73bc8  .runtime/local-ci/20261027-050537-40307/test-center-postgres.log
65b86bf4601d10967a1e7505f847f9995d0d69308827a9fdcca547eebb95ec87  .runtime/local-ci/20261027-050537-40307/rag-tests.log
bed60c6e6207586d6abbf3d4b07bef0f5bbd426a0b6a5a638581afd79e0d89a6  .runtime/local-ci/20261027-050537-40307/rag-cases.log
```

正式入口自动选择 backend；未运行无关 frontend、OCR 或 gateway 全量。上述 runtime 日志不进 Git，哈希与原始计划/摘要绑定本次本机证明；AC-20 的可审查原始目标红绿和隔离 PostgreSQL TAP 分别保存在同目录其他三个 Markdown 文件。
