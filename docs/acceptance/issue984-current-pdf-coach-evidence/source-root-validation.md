# 来源根兼容补证

实际测试对应实现提交 `1afa606f848a70affb88c55c3583d028070fc4df`。以下源码未再改动；当前仅补充Spec/证据。

- backend/src/learning-core/content/adapters/private-source-file-reader.ts SHA256 `705e59b570c9a03fed80f9a8d3cc7951cea5851722968049f60d2819840610bd`
- backend/test/private-source-file-reader.spec.ts SHA256 `6e832b85e0d2c5c2d4551c19ba52346f5160c3175c5b2b87d376510e78ee6165`
- backend/test/content-catalog-source-file-owner.spec.ts SHA256 `2d27c52e6466d8f4ee13354bb361848f54eab33d58bfdf2e9f6cd2dcb2209eaf`

实际命令（前两条cwd为backend）: `node --test --require ts-node/register test/content-catalog-source-file-owner.spec.ts test/private-source-file-reader.spec.ts`

```text
TAP version 13
# {"event":"teacher_assignable_content_shadow_allowlist_loaded","count":0}
# {"event":"teacher_assignable_content_shadow_allowlist_loaded","count":0}
# {"event":"teacher_assignable_content_shadow_allowlist_loaded","count":0}
# {"event":"teacher_assignable_content_shadow_allowlist_loaded","count":0}
# {"event":"teacher_assignable_content_shadow_allowlist_loaded","count":0}
# Subtest: ContentCatalog owns authorized, revision-bound source bytes and rechecks before its first byte
ok 1 - ContentCatalog owns authorized, revision-bound source bytes and rechecks before its first byte
  ---
  duration_ms: 1.180166
  type: 'test'
  ...
# Subtest: ContentCatalog maps only reader-owned range and version failures without exposing storage details
ok 2 - ContentCatalog maps only reader-owned range and version failures without exposing storage details
  ---
  duration_ms: 0.266042
  type: 'test'
  ...
# Subtest: versioned source-file HTTP path opens the cited immutable source after the root advances
ok 3 - versioned source-file HTTP path opens the cited immutable source after the root advances
  ---
  duration_ms: 0.430792
  type: 'test'
  ...
# Subtest: versioned source-file path rejects revoked access or an unmatched immutable hash
ok 4 - versioned source-file path rejects revoked access or an unmatched immutable hash
  ---
  duration_ms: 0.168083
  type: 'test'
  ...
# Subtest: private source reader uses the configured version root only when an explicit learning root is absent
ok 5 - private source reader uses the configured version root only when an explicit learning root is absent
  ---
  duration_ms: 4.751333
  type: 'test'
  ...
# Subtest: private source reader rejects a text body with a NUL beyond its signature window
ok 6 - private source reader rejects a text body with a NUL beyond its signature window
  ---
  duration_ms: 0.151833
  type: 'test'
  ...
# Subtest: private source reader rejects a same-size descriptor timestamp drift
ok 7 - private source reader rejects a same-size descriptor timestamp drift
  ---
  duration_ms: 0.077167
  type: 'test'
  ...
1..7
# tests 7
# suites 0
# pass 7
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 893.884417
```

实际命令（前两条cwd为backend）: `npm run build`

```text
npm notice run xiangyang-backend@1.0.0 build
npm notice run nest build
```

实际命令（前两条cwd为backend）: `bash scripts/local-ci.sh`

```text
检查范围：backend；计划：.runtime/local-ci/20261010-002622-56996/plan.json
▶ repository-safety（日志：.runtime/local-ci/20261010-002622-56996/repository-safety.log）
PASS repository-safety
▶ install-backend（日志：.runtime/local-ci/20261010-002622-56996/install-backend.log）
PASS install-backend
▶ install-frontend（日志：.runtime/local-ci/20261010-002622-56996/install-frontend.log）
PASS install-frontend
▶ install-services-pi-report（日志：.runtime/local-ci/20261010-002622-56996/install-services-pi-report.log）
PASS install-services-pi-report
▶ pi-report（日志：.runtime/local-ci/20261010-002622-56996/pi-report.log）
PASS pi-report
▶ prisma（日志：.runtime/local-ci/20261010-002622-56996/prisma.log）
PASS prisma
▶ photo-study-migration（日志：.runtime/local-ci/20261010-002622-56996/photo-study-migration.log）
… photo-study-migration 仍在运行：ok 1 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
PASS photo-study-migration
▶ backend（日志：.runtime/local-ci/20261010-002622-56996/backend.log）
… backend 仍在运行：ok 60 - benchmark 样本同时保留用户反馈和原回答教材来源
… backend 仍在运行：ok 206 - collaboration reminder HTTP adapters map the three active roles only through public v1
… backend 仍在运行：ok 266 - 课程管理模块能通过真实 Nest 依赖装配启动，无需访问数据库或模型
… backend 仍在运行：ok 363 - PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
… backend 仍在运行：ok 379 - PostgreSQL current ready import projection repair preserves artifacts and receipts and rolls back a fault
… backend 仍在运行：ok 528 - teacher structure is read from the active version and receives server-owned PDF and section refs
… backend 仍在运行：ok 606 - opt-in dedicated PostgreSQL keeps two parent actors isolated while a shared account reads the same User fact # SKIP
… backend 仍在运行：ok 696 - document delete preserves files if DB fails (batch=true, fails=true)
… backend 仍在运行：ok 847 - learning-core 深路径 import 只减不增（\#474 依赖边界棘轮）
… backend 仍在运行：ok 975 - 非学生角色读取今日计划在存储前拒绝；未绑定家长读候选被拒绝
… backend 仍在运行：ok 1141 - PostgreSQL: actual media transactions isolate owners, serialize revisions and roll back receipt failures
… backend 仍在运行：ok 1278 - PaperAssessmentBatchIntakeOrchestrator
… backend 仍在运行：ok 1429 - 已 claim automatic job 在最终化前失去资格时取消且不写 summary
… backend 仍在运行：ok 1510 - crop preserves a synthetic bar chart and all numeric labels before its cross-page question
… backend 仍在运行：ok 1560 - PrismaPaperAssessmentBatchFinalizedOutcomeSource fails closed on receipt, owner, scope, learner, unit, or attempt drift
… backend 仍在运行：ok 1689 - 强化练习 Prisma adapter 只依赖 LearningPlan 的公共纯契约，不反向导入其 adapter
… backend 仍在运行：ok 1818 - 人工复核 apply 对错误 owner 与过期 fence 失败关闭
… backend 仍在运行：ok 1958 - student source file ignores Range when If-Range does not match the authorized revision
… backend 仍在运行：ok 2066 - 追问流先展示后保存，断流不改变对话（failure=true）
… backend 仍在运行：ok 2166 - the teacher assignable-scope Adapter maps dependency_unavailable to its stable HTTP response
… backend 仍在运行：ok 2267 - recognition treats a null optional answer source as absent
… backend 仍在运行：ok 2442 - TutorFeedbackReviewAccessPolicy
… backend 仍在运行：ok 2526 - 真实 PostgreSQL：语义判别不可用时首次词汇作答仍持久化为待确认，不返回 500
… backend 仍在运行：ok 2655 - the correction book rejects malformed dependency output
… backend 仍在运行：ok 2693 - hint-only turn selects narrow guidance without restricting answer grading
… backend 仍在运行：ok 2693 - hint-only turn selects narrow guidance without restricting answer grading
… backend 仍在运行：ok 2693 - hint-only turn selects narrow guidance without restricting answer grading
… backend 仍在运行：ok 13 - isolated PostgreSQL + real HTTP: published dates, bound/self, version/read monotonicity, private files and revocation
PASS backend
▶ test-center-postgres（日志：.runtime/local-ci/20261010-002622-56996/test-center-postgres.log）
PASS test-center-postgres
▶ rag-tests（日志：.runtime/local-ci/20261010-002622-56996/rag-tests.log）
PASS rag-tests
▶ rag-cases（日志：.runtime/local-ci/20261010-002622-56996/rag-cases.log）
PASS rag-cases
▶ backend-build（日志：.runtime/local-ci/20261010-002622-56996/backend-build.log）
PASS backend-build
PASS repository-safety
PASS install-backend
PASS install-frontend
PASS install-services-pi-report
PASS pi-report
PASS prisma
PASS photo-study-migration
PASS backend
PASS test-center-postgres
PASS rag-tests
PASS rag-cases
PASS backend-build
CI 通过：1afa606f848a70affb88c55c3583d028070fc4df。可推送后登记本地 CI 状态。
```
