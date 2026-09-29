# Textbook Knowledge Point Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let an authorized administrator read each stored textbook knowledge point in full, inspect its real source, and record a version-bound human review.

**Architecture:** Courses Admin owns the knowledge point tree and review commands. Knowledge Admin supplies permission-checked, versioned textbook source reading. The page renders existing data and records an independent review verdict; it does not generate or publish content.

**Tech Stack:** NestJS, Prisma/PostgreSQL, Vue 3, Element Plus, Node test runner, local staging and local CI scripts.

**Spec:** `docs/superpowers/specs/2026-09-29-textbook-knowledge-review-design.md`; Issue #937.

## Global Constraints

- A knowledge point is not a RAG retrieval chunk. Never join `lessonContent.knowledgePoints` by title to `KnowledgePoint`.
- Display the entire stored `KnowledgePoint.description`; missing text and missing exact source must be visible.
- An effective approval requires the current text hash, a ready document version, an active unambiguous section binding, and matching expected review revision.
- The local full-service entry is `bash scripts/local-staging.sh <sync|start|status|stop>`. Do not use direct dev servers for full-path validation.
- Run `bash scripts/local-ci.sh` with automatic component routing. A schema migration triggers its planned full scope; do not manually downgrade it.
- PR text must say `关联 #937`; use `bash scripts/verified-pr.sh create` only after local CI proof and a clean commit. Do not merge, deploy, or close the Issue.

## File map

- `backend/scripts/audit-textbook-review-coverage.ts`: read-only, per-textbook inventory for the target staging database.
- `backend/prisma/schema.prisma` and one migration directory: version-bound review state and immutable review events.
- `backend/src/courses-admin/textbook-knowledge-review.service.ts`: authoritative list, detail, current-source resolution, and guarded review command.
- `backend/src/courses-admin/textbook-knowledge-review.controller.ts`: small authenticated HTTP surface.
- `backend/src/courses-admin/courses-admin.module.ts`: register the service and controller.
- `frontend/src/views/admin/TextbookKnowledgeReview.vue`: tree, complete body, optional source panel, and review controls.
- `frontend/src/router/index.ts`, `frontend/src/router/guard.ts`, and `frontend/src/layout/TeacherLayout.vue`: management route, nested-role enforcement, and menu entry.
- `backend/test/textbook-knowledge-review.spec.ts` and `frontend/test/textbook-knowledge-review.spec.mjs`: behavior regressions.

### Task 1: Prove which real content can be reviewed

**Files:** Create `backend/scripts/audit-textbook-review-coverage.ts`; create `backend/test/textbook-review-coverage.spec.ts`; update Issue #937 with counts, not document text.

**Interfaces:** Script prints JSON per `(gradeId, subjectId, textbookId, courseId|null)`, including books with ready documents but no course, with `readyDocumentCount`, `lessonCount`, `knowledgePointCount`, `nonemptyDescriptionCount`, `lessonLevelCandidateCount`, and `ambiguousBindingCount`, plus `exactKnowledgePointSourceMapping: "unavailable"` and outline/section/body-length gap counts.

- [ ] **Step 1: Write the failing projection test.** Use a fixture with three points: one nonempty description and one active ready section binding, one empty description, and one lesson with two bindings. Assert counts `3/1/1/1` for total, complete, unique, ambiguous. A point with two bindings must not be counted as a unique candidate. A unique lesson binding still is not a point-level confirmed source.
- [ ] **Step 2: Run `cd backend && node --test --require ts-node/register test/textbook-review-coverage.spec.ts`; verify failure because the projection is absent.**
- [ ] **Step 3: Implement a read-only Prisma query and pure projection.** Query courses with their grade, subject, textbook, chapters, knowledge points and active bindings. Count a lesson-level source candidate only when one active binding has `sectionVersionId`, its version is the document's current ready version, and the document belongs to the course's selected knowledge base; use `description.trim().length > 0` for body presence. Print counts and IDs, never full textbook or knowledge-point content or credentials.
- [ ] **Step 4: Run that focused test and then run the script against `xiangyang_staging` only through the configured local staging environment.** If the worktree has no `scripts/local-staging.sh` or the staging instance is owned by another task, record the blocked real-data step and continue independent code work; do not start direct services or copy another task's uncommitted hook as a shortcut.
- [ ] **Step 5: Commit only the inventory script and test, then add actual counts or the precise environment limitation to Issue #937.**

### Task 2: Persist an honest review verdict

**Files:** Modify `backend/prisma/schema.prisma`; create `backend/prisma/migrations/20260929130000_textbook_knowledge_review/migration.sql`; create `backend/src/courses-admin/textbook-knowledge-review.service.ts`; create `backend/test/textbook-knowledge-review.spec.ts`.

**Interfaces:** `reviewKnowledgePoint(input: { actorId: number; knowledgePointId: number; expectedRevision: number; decision: 'pass' | 'problem' | 'pending'; note: string; confirmedBindingId?: number }): Promise<ReviewResult>`; `ReviewResult` contains `status`, `revision`, `reviewedAt`, `contentHash`, `documentVersionRef`, and `sectionVersionRef`.

- [ ] **Step 1: Write focused failing tests for guarded transitions.** Cover missing note for `problem`, empty `description` for `pass`, missing or duplicate active section bindings, missing explicit confirmation for pass, non-current ready source version, wrong knowledge base, stale `expectedRevision`, unauthorized actor, and a previously passed review becoming ineffective when the stored text or source version changes.
- [ ] **Step 2: Run `cd backend && node --test --require ts-node/register test/textbook-knowledge-review.spec.ts`; verify the absent service and/or failing scenarios.**
- [ ] **Step 3: Add Prisma models and SQL migration.** Store one current row keyed by `knowledgePointId` with `contentHash CHAR(64)`, `documentVersionId`, `sectionVersionId`, `status`, `revision`, `note`, `reviewedById`, and `reviewedAt`. Append one event per transition with old/new status and binding IDs. Use a transaction that reads the current point and unique active ready binding, computes `sha256(description)`, checks revision and the explicitly confirmed binding ID for pass, updates conditionally, and inserts the event. A lesson-level binding is only a candidate until the reviewer confirms it for this point. Return conflict on stale revision.
- [ ] **Step 4: Re-run the focused test; validate schema with `cd backend && npx prisma validate`.** Verify an approval remains stored for audit but evaluates to `needs_re_review` when content hash or binding changes.
- [ ] **Step 5: Commit schema, migration, service, and tests.**

### Task 3: Expose complete text and authorized source

**Files:** Create `backend/src/courses-admin/textbook-knowledge-review.controller.ts`; modify `backend/src/courses-admin/courses-admin.module.ts`; extend `backend/src/courses-admin/textbook-knowledge-review.service.ts`; extend `backend/test/textbook-knowledge-review.spec.ts`.

**Interfaces:** `GET /courses-admin/textbook-reviews?gradeId=&subjectId=&textbookId=` returns only actual books and aggregate counts; `GET /courses-admin/textbook-reviews/points/:id` returns exact `description`, tree labels, source precision, current effective status and revision; `POST /courses-admin/textbook-reviews/points/:id/review` accepts `{ decision, note, expectedRevision, confirmedBindingId? }`.

- [ ] **Step 1: Write failing controller/service tests.** Assert unauthorized users cannot read, an unrelated knowledge base and its source file are not exposed, missing body is `null` with `bodyState: 'missing'`, a unique active current-ready section returns a candidate version and page with `sourcePrecision: 'lesson_candidate'`, and ambiguous bindings return `sourcePrecision: 'ambiguous'` with `canPass: false`.
- [ ] **Step 2: Run the focused backend test and confirm failure.**
- [ ] **Step 3: Implement cursor/paged list and detail reads using IDs, not names, for joins.** Reuse existing `course:view` and `knowledge_base:view` permissions plus Knowledge Admin's document access rule; recheck actor permissions in service on every read and write. Return full `description` with no length truncation. Return the document ID and version only for an authorized source. Add `GET /courses-admin/textbook-reviews/points/:id/source-file?expectedVersionRef=...`, reject with 409 if the current candidate version differs from the detail the reviewer saw, and recheck this actor's access to the selected knowledge base, then open the authorized current version's immutable `DocumentVersionSource.storageObjectRef` with `DOCUMENT_VERSION_SOURCE_STORAGE.openImmutableRead` and stream that exact PDF. Do not re-read the mutable document-root `filePath` after checking the version. The existing generic file endpoint checks only global permission and must not be treated as the review page's authorization boundary.
- [ ] **Step 4: Re-run focused backend tests and build.** Confirm no endpoint returns private source data to a user who has course access but lacks that knowledge base permission.
- [ ] **Step 5: Commit the HTTP surface and tests.**

### Task 4: Build the approved management page

**Files:** Create `frontend/src/views/admin/TextbookKnowledgeReview.vue`; modify `frontend/src/router/index.ts`, `frontend/src/router/guard.ts`, and `frontend/src/layout/TeacherLayout.vue`; create `frontend/test/textbook-knowledge-review.spec.mjs`.

**Interfaces:** The page consumes Task 3's list/detail/review DTOs and a review-specific, per-knowledge-base authorized source-file endpoint. It sends `expectedRevision` from the displayed detail and `confirmedBindingId` only after the reviewer explicitly confirms the candidate source for the selected point.

- [ ] **Step 1: Write a failing frontend behavior test.** Verify the route/menu entry and parent/child role intersection, full body display (including the final paragraph), missing-source reason, disabled pass until the reviewer confirms a valid candidate, required reason for `problem`, and stale response protection after switching points.
- [ ] **Step 2: Run `cd frontend && node --test test/textbook-knowledge-review.spec.mjs`; verify failure.**
- [ ] **Step 3: Implement the page from the accepted Demo hierarchy.** Render `description` with existing `frontend/src/utils/richMarkdown.ts` in safe mode; preserve whitespace and horizontal formula overflow. Keep source panel closed until requested. Add an explicit per-point source confirmation control, scoped to the currently selected point and current candidate ID; switching points resets that confirmation. Fetch PDF as a Blob through the authenticated request client, revoke object URLs on close, and cancel or discard stale point/source requests. After save, refresh detail and counts; keep the note on error.
- [ ] **Step 4: Run the focused frontend test and `cd frontend && npm run build`.** Check mobile reading width and a long body manually in the browser.
- [ ] **Step 5: Commit the route, menu, page, and test.**

### Task 5: Verify, record, and create the formal PR

**Files:** No new product code unless a check finds a defect; update Issue #937 with exact evidence; write PR body in a temporary file.

- [ ] **Step 1: Run `bash scripts/local-ci.sh` once on the final clean committed tree.** Schema/migration changes require the planner's full scope. Inspect logs and fix failures introduced by this branch, starting from the smallest reproducer before rerunning the required entry.
- [ ] **Step 2: Through `bash scripts/local-staging.sh sync` and `start`, test a real mathematics book and a real English book only after the independent staging slot is free.** Confirm every displayed title/body/source comes from the current database. Test a valid verdict, a missing-content item, version invalidation, refresh persistence, and an unauthorized account. Stop with the same hook when done.
- [ ] **Step 3: Record actual book counts, tested commit SHA, UI path, CI result, and unverified scope on Issue #937.** Do not claim that every target textbook is complete if the inventory disagrees.
- [ ] **Step 4: Create a non-draft PR with `bash scripts/verified-pr.sh create '教材知识点正文复核' /private/tmp/textbook-review-pr-body.md`; include `关联 #937`, final behavior, test evidence, and incomplete acceptance.** Attach the PR URL to this task. The PR remains open; merge, deployment and Issue closure are separate decisions.
