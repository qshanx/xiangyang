# Photo notebooks execution addendum

Tracking issue: https://github.com/qshanx/xiangyang/issues/874 (scope and acceptance record; implementation in progress).

Spec: `docs/向阳学习产品-PRD与决策过程/产品发现与战略/00-主题档案/错题学习体验与入口/06-PRD/2026-09-26-完整错题本交互Spec.md`.
Base plan: `docs/向阳学习产品-PRD与决策过程/产品发现与战略/00-主题档案/错题学习体验与入口/07-研发与验收/2026-09-26-统一拍题三模式实施计划.md`.

User explicitly requested execution after restating acceptance: three working modes (solve, original AI teaching, collect); create a notebook, upload from inside it, confirm directly into that notebook, persistent after refresh; mobile and desktop. The user authorized subagent execution, then local integration and local deployment. On 2026-09-26 the user approved narrowing the baseline to latest main plus this feature and necessary original four-step teaching dependencies only. Unrelated homepage, parent, vocabulary and other old changes stay in the recovery snapshot and original checkout. No production deployment or remote push authorized. Full prototype-only deletion/versioning details remain proposals; do not invent destructive behavior.

Global constraints: owner-scoped private data; explicit original-question enrollment only; no hidden WrongQuestion for uncollected teaching; original teaching rules; no auto grading/printing; model routing unchanged; no production DB; original shared merge untouched. Current implementation starts from main f6bad128 in the managed photo-study-main checkout. Prior snapshot d1765104 and Task 0 stash remain recovery sources, not the feature baseline.

### Task 0: Notebook foundation

Ownership: create `backend/src/student/notebooks/student-notebooks.service.ts`, `student-notebooks.controller.ts`, `backend/test/student-notebooks.spec.ts`, `backend/test/student-notebooks.postgres.integration.spec.ts`; modify `backend/prisma/schema.prisma`, create additive migration, register in student.module.ts. Do not change photo or coach services yet.

Contract: private StudentWrongQuestionNotebook with integer id, userId, name, createdAt, updatedAt, unique userId/name. WrongQuestion gains nullable notebookId FK; null is unclassified. No backfill guessing. Default books are initialized idempotently on authenticated list using Mathematics/Chinese/English Chinese labels 数学、语文、英语. Methods list(userId), create(userId,{name}), requireOwned(userId,id), assign(userId,wrongQuestionIds,notebookId). DTO is {id,name,count}; only owner data, no public model bytes. Routes under /student/wrong-question-notebooks: GET, POST, PATCH /:id/questions with {wrongQuestionIds}. Controller derives userId from current student guards, not body. Name trim/nonempty/max24, reject reserved 全部/全部错题/未分类, duplicate returns 409. Creation defaults must not be recreated after every list if future delete support arrives; deletion not in Task 0.

- [ ] Write behavior tests with actual assertions: create(' 数学专项 ') yields trimmed owner notebook; whitespace/25-char/reserved rejected; foreign notebook and foreign question cannot be assigned; replay assign preserves one wrong record; list counts respect owner.
- [ ] Run focused tests and capture RED.
- [ ] Implement minimal Prisma service/controller and schema/migration with transaction-scoped owner checks and database-enforced same-owner association (composite FK or equivalent constraint). All selected wrong IDs must belong to caller before any update; atomic batch assignment.
- [ ] Test additive migration on isolated PostgreSQL only; tests must not default to application DATABASE_URL. Generate only isolated worktree Prisma client. Run focused tests, prisma validate, backend typecheck. Record unrelated baseline errors separately.
- [ ] Self-review, commit exact task paths and write report. No subagents, no pushes, no production DB or .env reads.

### Tasks 1–6: Existing plan, with notebook propagation

Execute existing plan tasks sequentially after Task 0 review. Task 1 Batch has nullable targetNotebookId owned by caller, persisted and included in BatchView; never accept another user's target. Task 4 collection requires valid target and atomically assigns new wrong record inside the existing collection transaction. Task 5 route accepts notebookId as untrusted input, validates it server-side, preserves through draft and review; notebook UI lists/creates using Task 0, opens capture with current target. No redundant target-selection screen. Task 6 adds responsive workspace and right/full-screen source/detail drawer, retaining original teacher integration and old routes. Use spec mobile/desktop behavior. Move/rename may be added only where approved and necessary, deletion not silently added.

Preflight: T0→T1 target ownership; T0→T4 transaction assignment; T0→T5 create/list DTO; T1→T2 candidate revision; T1→T3 session persistence; T1→T4 atomic receipts; T1→T5 private batch DTO; T1→T6 restored source; T2→T3 verified private card; T2→T4 full review; T2→T5 crop regions; T2→T6 source shape; T3→T4 same-session association; T3→T5 target redirect; T3→T6 old/new coach transport; T4→T5 collect results; T4→T6 explicit enrollment; T5→T6 routes and components. Shared schema/module/service edits run sequentially. Each task agrees with its own test scope; existing plan snippets are illustrative and must be reconciled with actual fixture signatures, not copied into non-compiling tests.

Ruling: user acceptance authorizes core multi-notebook create/association plus prior three-mode plan; destructive prototype controls are not automatically implemented. Cost if wrong: remaining management functions need a later scope confirmation, not accidental data loss.
