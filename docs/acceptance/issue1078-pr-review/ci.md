# 原始 CI 结果

关联 #1078。此处固定已经完成的结果；新文档提交的默认 CI 另在 Issue 留痕。config 使用受控 CLI 夹具，不等同真实模型审查。

### .runtime/local-ci/20261022-224133-41499/plan.json

原文件 SHA256：`8485381f71a467ddf02eeb62b9a2a31b89234e668d4f111c7c66b7e92a0d12dc`；以下仅脱敏本机路径，保留内容及失败。

````json
{"scope":"config","components":["config"],"base":"e772703a025271685fab99a8f01b9df0f75acbb9","source":"local","files":["AGENTS.md","CLAUDE_MAP.md","PROJECT_LOG.md","TESTS.md","docs/agents/pr-agent-review.md","docs/agents/spec-contract.md","docs/specs/2026-10-22-pr-review-lessons.md","scripts/local-ci-plan.mjs","scripts/pr-agent-review.mjs","scripts/test/local-ci-plan.spec.mjs","scripts/test/pr-agent-review-runtime.spec.mjs","scripts/test/pr-agent-review-scope.spec.mjs","scripts/test/pr-agent-review.spec.mjs"]}

````

### .runtime/local-ci/20261022-224133-41499/summary.txt

原文件 SHA256：`d47bd1e83d46720f42974992c25946463429405fce31d99f4197a76557c33cb0`；以下仅脱敏本机路径，保留内容及失败。

````text
PASS repository-safety
PASS install-backend
PASS configuration

````

### .runtime/local-ci/20261022-224133-41499/repository-safety.log

原文件 SHA256：`e2fa9269299001b91e85a5f953d55098505d87939c213faa56dfc455a53a9b8d`；以下仅脱敏本机路径，保留内容及失败。

````text
✅ 仓库安全检查通过

````

### .runtime/local-ci/20261022-224133-41499/configuration.log

原文件 SHA256：`5484395914542e34dc8831dc31a0d6f5f6e0725477734dfdc378eeac056ec418`；以下仅脱敏本机路径，保留内容及失败。

````text
TAP version 13
# Subtest: requires evidence, not a generic completed comment
ok 1 - requires evidence, not a generic completed comment
  ---
  duration_ms: 0.796125
  type: 'test'
  ...
# Subtest: accepts exact approved record with real path evidence
ok 2 - accepts exact approved record with real path evidence
  ---
  duration_ms: 0.408625
  type: 'test'
  ...
# Subtest: rejects body/title changes and edited record after approval
ok 3 - rejects body/title changes and edited record after approval
  ---
  duration_ms: 0.104375
  type: 'test'
  ...
# Subtest: rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations
ok 4 - rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations
  ---
  duration_ms: 0.721375
  type: 'test'
  ...
# Subtest: latest malformed or null record cannot fall back to old approval
ok 5 - latest malformed or null record cannot fall back to old approval
  ---
  duration_ms: 0.131875
  type: 'test'
  ...
# Subtest: rejects failed/skipped tests, remaining work and mock-only functional checks
ok 6 - rejects failed/skipped tests, remaining work and mock-only functional checks
  ---
  duration_ms: 0.196958
  type: 'test'
  ...
# Subtest: rejects local file evidence and self/cyclic immediate parent
ok 7 - rejects local file evidence and self/cyclic immediate parent
  ---
  duration_ms: 0.311875
  type: 'test'
  ...
# Subtest: cancellation requires reason, fresh human approval and not_planned closure
ok 8 - cancellation requires reason, fresh human approval and not_planned closure
  ---
  duration_ms: 0.248875
  type: 'test'
  ...
# Subtest: missing evidence reopens and always records a reason
ok 9 - missing evidence reopens and always records a reason
  ---
  duration_ms: 0.613917
  type: 'test'
  ...
# Subtest: failed trusted CI reopens even with human approval
ok 10 - failed trusted CI reopens even with human approval
  ---
  duration_ms: 0.412375
  type: 'test'
  ...
# Subtest: successful closure audits and updates parent once; duplicate delivery is idempotent
ok 11 - successful closure audits and updates parent once; duplicate delivery is idempotent
  ---
  duration_ms: 0.552667
  type: 'test'
  ...
# Subtest: read-only preflight provides body hash without any mutations
ok 12 - read-only preflight provides body hash without any mutations
  ---
  duration_ms: 0.136416
  type: 'test'
  ...
# Subtest: already reopened issue never gets closed automatically
ok 13 - already reopened issue never gets closed automatically
  ---
  duration_ms: 0.088208
  type: 'test'
  ...
# Subtest: concurrent record replacement invalidates the original verification
ok 14 - concurrent record replacement invalidates the original verification
  ---
  duration_ms: 0.195875
  type: 'test'
  ...
# Subtest: PR numbers are ignored
ok 15 - PR numbers are ignored
  ---
  duration_ms: 0.085458
  type: 'test'
  ...
# Subtest: only explicit checklists, including checked and same-repo links
ok 16 - only explicit checklists, including checked and same-repo links
  ---
  duration_ms: 0.966541
  type: 'test'
  ...
# Subtest: discovers reverse parent from maintainer comments even if child omitted parents
ok 17 - discovers reverse parent from maintainer comments even if child omitted parents
  ---
  duration_ms: 0.530375
  type: 'test'
  ...
# Subtest: ignores outsider comments and checklist PR references
ok 18 - ignores outsider comments and checklist PR references
  ---
  duration_ms: 0.736125
  type: 'test'
  ...
# Subtest: native parent and descendants work without any Markdown
ok 19 - native parent and descendants work without any Markdown
  ---
  duration_ms: 0.329792
  type: 'test'
  ...
# Subtest: checked checkbox cannot replace actual state or acceptance
ok 20 - checked checkbox cannot replace actual state or acceptance
  ---
  duration_ms: 0.555417
  type: 'test'
  ...
# Subtest: valid acceptance and actual gate audit count as completed; body edits revoke it
ok 21 - valid acceptance and actual gate audit count as completed; body edits revoke it
  ---
  duration_ms: 0.570708
  type: 'test'
  ...
# Subtest: human text impersonating audit is not trusted
ok 22 - human text impersonating audit is not trusted
  ---
  duration_ms: 0.155
  type: 'test'
  ...
# Subtest: reopened child reopens completed parent and refreshes single map comment
ok 23 - reopened child reopens completed parent and refreshes single map comment
  ---
  duration_ms: 0.675375
  type: 'test'
  ...
# Subtest: cancelled parent is not reopened as if delivered
ok 24 - cancelled parent is not reopened as if delivered
  ---
  duration_ms: 0.339542
  type: 'test'
  ...
# Subtest: cycles and cross-repository native children fail instead of silently completing
ok 25 - cycles and cross-repository native children fail instead of silently completing
  ---
  duration_ms: 1.049167
  type: 'test'
  ...
# Subtest: closed parent with its own approval is rejected for unfinished child
ok 26 - closed parent with its own approval is rejected for unfinished child
  ---
  duration_ms: 0.752042
  type: 'test'
  ...
# Subtest: graph API failure cannot accept a closed issue
ok 27 - graph API failure cannot accept a closed issue
  ---
  duration_ms: 0.244458
  type: 'test'
  ...
# Subtest: read-only map preflight never edits parent or child
ok 28 - read-only map preflight never edits parent or child
  ---
  duration_ms: 0.345458
  type: 'test'
  ...
# Subtest: removing a legacy task list clears stale map instead of retaining old blockers
ok 29 - removing a legacy task list clears stale map instead of retaining old blockers
  ---
  duration_ms: 0.493792
  type: 'test'
  ...
1..29
# tests 29
# suites 0
# pass 29
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 85.952333
TAP version 13
# Subtest: CI binds success to a clean commit and fails closed after a failed rerun
ok 1 - CI binds success to a clean commit and fails closed after a failed rerun
  ---
  duration_ms: 38151.005416
  type: 'test'
  ...
# Subtest: composite deployment action delegates to the shared trusted-proof gate
ok 2 - composite deployment action delegates to the shared trusted-proof gate
  ---
  duration_ms: 0.643208
  type: 'test'
  ...
# Subtest: coverage binds the real Git diff, components and tested tree
ok 3 - coverage binds the real Git diff, components and tested tree
  ---
  duration_ms: 734.318583
  type: 'test'
  ...
# Subtest: Codex hook blocks full CI before execution across worktrees
ok 4 - Codex hook blocks full CI before execution across worktrees
  ---
  duration_ms: 1594.34375
  type: 'test'
  ...
# Subtest: dependency cache reuses unchanged installs and invalidates changed or missing locks
ok 5 - dependency cache reuses unchanged installs and invalidates changed or missing locks
  ---
  duration_ms: 1320.981958
  type: 'test'
  ...
# Subtest: textbook changes select a nonempty textbook suite while shared services retain backend coverage
ok 6 - textbook changes select a nonempty textbook suite while shared services retain backend coverage
  ---
  duration_ms: 118.144708
  type: 'test'
  ...
# Subtest: photo and wrongbook changes select their business chain, not whole components
ok 7 - photo and wrongbook changes select their business chain, not whole components
  ---
  duration_ms: 0.318917
  type: 'test'
  ...
# Subtest: photo and wrongbook UI changes always retain the voice browser regression gate
ok 8 - photo and wrongbook UI changes always retain the voice browser regression gate
  ---
  duration_ms: 4.77425
  type: 'test'
  ...
# Subtest: module includes database, shared contracts and browser cases but excludes unrelated suites
ok 9 - module includes database, shared contracts and browser cases but excludes unrelated suites
  ---
  duration_ms: 1.749
  type: 'test'
  ...
# Subtest: supervisor selects module files, preserves builds and clears external selection
ok 10 - supervisor selects module files, preserves builds and clears external selection
  ---
  duration_ms: 0.382542
  type: 'test'
  ...
# Subtest: isolated PostgreSQL runner only appends learning-report e2e for a selected report suite
ok 11 - isolated PostgreSQL runner only appends learning-report e2e for a selected report suite
  ---
  duration_ms: 0.314833
  type: 'test'
  ...
# Subtest: module coverage cannot certify another module or the whole component
ok 12 - module coverage cannot certify another module or the whole component
  ---
  duration_ms: 146.648
  type: 'test'
  ...
# Subtest: shared policy stops old worktrees from rerunning a whole component for module-only edits
ok 13 - shared policy stops old worktrees from rerunning a whole component for module-only edits
  ---
  duration_ms: 0.239125
  type: 'test'
  ...
# Subtest: real component runners execute only selected files and reject empty or failed selections
ok 14 - real component runners execute only selected files and reject empty or failed selections
  ---
  duration_ms: 497.618
  type: 'test'
  ...
# Subtest: only the registered textbook tab visual evidence is documentation
ok 15 - only the registered textbook tab visual evidence is documentation
  ---
  duration_ms: 2.132625
  type: 'test'
  ...
# Subtest: core learning runner and its regression tests belong to config CI
ok 16 - core learning runner and its regression tests belong to config CI
  ---
  duration_ms: 0.0545
  type: 'test'
  ...
# Subtest: quality tools stay in config while runtime and unknown changes retain their actual scope
ok 17 - quality tools stay in config while runtime and unknown changes retain their actual scope
  ---
  duration_ms: 0.100916
  type: 'test'
  ...
# Subtest: read-aloud exception allows only one version literal and retains every other byte
ok 18 - read-aloud exception allows only one version literal and retains every other byte
  ---
  duration_ms: 0.226
  type: 'test'
  ...
# Subtest: planner verifies the complete working tree diff against the real baseline
ok 19 - planner verifies the complete working tree diff against the real baseline
  ---
  duration_ms: 427.6235
  type: 'test'
  ...
# Subtest: documentation and CI configuration avoid business regression
ok 20 - documentation and CI configuration avoid business regression
  ---
  duration_ms: 0.326458
  type: 'test'
  ...
# Subtest: \#1066 registers only exact synthetic review evidence without narrowing business gates
ok 21 - \#1066 registers only exact synthetic review evidence without narrowing business gates
  ---
  duration_ms: 0.1815
  type: 'test'
  ...
# Subtest: fixed English visual evidence is documentation without exempting unknown files or runtime edits
ok 22 - fixed English visual evidence is documentation without exempting unknown files or runtime edits
  ---
  duration_ms: 0.094958
  type: 'test'
  ...
# Subtest: \#1055 registers only inspected synthetic card evidence and preserves business scope
ok 23 - \#1055 registers only inspected synthetic card evidence and preserves business scope
  ---
  duration_ms: 0.226958
  type: 'test'
  ...
# Subtest: \#984 textbook review evidence allows only the committed redacted readback and screenshots
ok 24 - \#984 textbook review evidence allows only the committed redacted readback and screenshots
  ---
  duration_ms: 0.616459
  type: 'test'
  ...
# Subtest: \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
ok 25 - \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
  ---
  duration_ms: 0.153083
  type: 'test'
  ...
# Subtest: health compatibility and staging status tests use config checks without weakening deployment scope
ok 26 - health compatibility and staging status tests use config checks without weakening deployment scope
  ---
  duration_ms: 0.072042
  type: 'test'
  ...
# Subtest: report storage runtime config is critical; named database runners execute backend checks
ok 27 - report storage runtime config is critical; named database runners execute backend checks
  ---
  duration_ms: 0.275833
  type: 'test'
  ...
# Subtest: isolated component changes select the component gate
ok 28 - isolated component changes select the component gate
  ---
  duration_ms: 0.040417
  type: 'test'
  ...
# Subtest: diagram prompt-only changes select the constrained prompt gate
ok 29 - diagram prompt-only changes select the constrained prompt gate
  ---
  duration_ms: 0.02825
  type: 'test'
  ...
# Subtest: vocabulary changes select the affected component gate
ok 30 - vocabulary changes select the affected component gate
  ---
  duration_ms: 0.308917
  type: 'test'
  ...
# Subtest: \#650 partial exception matches only reviewed contents and rejects widened scope
ok 31 - \#650 partial exception matches only reviewed contents and rejects widened scope
  ---
  duration_ms: 124.393459
  type: 'test'
  ...
# Subtest: textbook ingestion maps only textbook-owned changes to textbook plus config CI
ok 32 - textbook ingestion maps only textbook-owned changes to textbook plus config CI
  ---
  duration_ms: 0.235833
  type: 'test'
  ...
# Subtest: shared, schema and dependency changes select components; unknown paths block
ok 33 - shared, schema and dependency changes select components; unknown paths block
  ---
  duration_ms: 0.073459
  type: 'test'
  ...
# Subtest: frontend archive release and its regression test select config without exempting adjacent deployment files
ok 34 - frontend archive release and its regression test select config without exempting adjacent deployment files
  ---
  duration_ms: 0.027041
  type: 'test'
  ...
# Subtest: reviewed release probe scripts select configuration without widening unknown deployment files
ok 35 - reviewed release probe scripts select configuration without widening unknown deployment files
  ---
  duration_ms: 0.030125
  type: 'test'
  ...
# Subtest: fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
ok 36 - fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
  ---
  duration_ms: 0.029542
  type: 'test'
  ...
# Subtest: diagram exception checks literal contents, never trusts the service path
ok 37 - diagram exception checks literal contents, never trusts the service path
  ---
  duration_ms: 0.206375
  type: 'test'
  ...
# Subtest: reviewed chat lifecycle module uses frontend gate without exempting shared contracts
ok 38 - reviewed chat lifecycle module uses frontend gate without exempting shared contracts
  ---
  duration_ms: 0.039541
  type: 'test'
  ...
# Subtest: actual diagram sources narrow only named literals and preserve surrounding instructions
ok 39 - actual diagram sources narrow only named literals and preserve surrounding instructions
  ---
  duration_ms: 1.963375
  type: 'test'
  ...
# Subtest: planner validates prompt changes against Git, including untracked and deleted services
ok 40 - planner validates prompt changes against Git, including untracked and deleted services
  ---
  duration_ms: 359.084083
  type: 'test'
  ...
# Subtest: ordinary student, API, router and backend feature changes stay component-scoped
ok 41 - ordinary student, API, router and backend feature changes stay component-scoped
  ---
  duration_ms: 0.08725
  type: 'test'
  ...
# Subtest: security and nested public contracts retain affected component gates
ok 42 - security and nested public contracts retain affected component gates
  ---
  duration_ms: 0.03475
  type: 'test'
  ...
# Subtest: RBAC services, controllers and DTOs require backend and frontend CI
ok 43 - RBAC services, controllers and DTOs require backend and frontend CI
  ---
  duration_ms: 0.030875
  type: 'test'
  ...
# Subtest: \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
ok 44 - \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
  ---
  duration_ms: 1646.184917
  type: 'test'
  ...
# Subtest: Pi container and staging configuration require backend and config checks
ok 45 - Pi container and staging configuration require backend and config checks
  ---
  duration_ms: 0.151375
  type: 'test'
  ...
# Subtest: only versioned Unit 1 final media is registered as frontend impact
ok 46 - only versioned Unit 1 final media is registered as frontend impact
  ---
  duration_ms: 0.118792
  type: 'test'
  ...
# Subtest: photo reference integration narrows only exact additions in shared entrypoints
ok 47 - photo reference integration narrows only exact additions in shared entrypoints
  ---
  duration_ms: 0.189042
  type: 'test'
  ...
# Subtest: \#984 Grade 9 code evidence registers only the inspected artifact paths
ok 48 - \#984 Grade 9 code evidence registers only the inspected artifact paths
  ---
  duration_ms: 0.15075
  type: 'test'
  ...
# Subtest: shared hook verifies the pushing worktree and reuses its partial proof
ok 49 - shared hook verifies the pushing worktree and reuses its partial proof
  ---
  duration_ms: 1685.975334
  type: 'test'
  ...
# Subtest: pre-push stops before unverified full CI and only starts an eligible partial plan
ok 50 - pre-push stops before unverified full CI and only starts an eligible partial plan
  ---
  duration_ms: 702.585667
  type: 'test'
  ...
# Subtest: a database migration without a verified baseline plans backend partial CI
ok 51 - a database migration without a verified baseline plans backend partial CI
  ---
  duration_ms: 1338.668959
  type: 'test'
  ...
# Subtest: reuse full local evidence across worktrees and equal trees without remote status
ok 52 - reuse full local evidence across worktrees and equal trees without remote status
  ---
  duration_ms: 5732.960291
  type: 'test'
  ...
# Subtest: task branch uses its local main ancestor without rechecking older migrations
ok 53 - task branch uses its local main ancestor without rechecking older migrations
  ---
  duration_ms: 441.003708
  type: 'test'
  ...
# Subtest: release protection audit validates tag coverage, bypasses, reviewers and deployment sources
ok 54 - release protection audit validates tag coverage, bypasses, reviewers and deployment sources
  ---
  duration_ms: 7105.043541
  type: 'test'
  ...
# Subtest: different work directories serialize and release the shared lock
ok 55 - different work directories serialize and release the shared lock
  ---
  duration_ms: 1006.02525
  type: 'test'
  ...
# Subtest: cancellation reaps the worker before admitting the next run
ok 56 - cancellation reaps the worker before admitting the next run
  ---
  duration_ms: 98.029125
  type: 'test'
  ...
# Subtest: Ctrl+C reaps the worker and releases the lock
ok 57 - Ctrl+C reaps the worker and releases the lock
  ---
  duration_ms: 55.67225
  type: 'test'
  ...
# Subtest: cancellation reaps a descendant that ignores TERM before releasing the lock
ok 58 - cancellation reaps a descendant that ignores TERM before releasing the lock
  ---
  duration_ms: 2429.586334
  type: 'test'
  ...
# Subtest: failed workers release the lock for a later run
ok 59 - failed workers release the lock for a later run
  ---
  duration_ms: 123.832083
  type: 'test'
  ...
# Subtest: cancellation revokes a pending local-ci success credential
ok 60 - cancellation revokes a pending local-ci success credential
  ---
  duration_ms: 112.107625
  type: 'test'
  ...
# Subtest: a stale lock is retained instead of starting another heavy run
ok 61 - a stale lock is retained instead of starting another heavy run
  ---
  duration_ms: 93.245834
  type: 'test'
  ...
# Subtest: configuration checks use their own serial queue; mixed business checks still wait
ok 62 - configuration checks use their own serial queue; mixed business checks still wait
  ---
  duration_ms: 800.938625
  type: 'test'
  ...
# Subtest: signing preflight validates existing configuration without emitting a proof or key
ok 63 - signing preflight validates existing configuration without emitting a proof or key
  ---
  duration_ms: 222.090875
  type: 'test'
  ...
# Subtest: trusted proof is bound to repository, SHA, tree, scope, runner and expiry
ok 64 - trusted proof is bound to repository, SHA, tree, scope, runner and expiry
  ---
  duration_ms: 1.9305
  type: 'test'
  ...
# Subtest: deployment rejects a self-reported local-ci success without trusted proof
ok 65 - deployment rejects a self-reported local-ci success without trusted proof
  ---
  duration_ms: 1914.744458
  type: 'test'
  ...
# Subtest: read-aloud proof requires explicit signer scope permission and retains signature binding
ok 66 - read-aloud proof requires explicit signer scope permission and retains signature binding
  ---
  duration_ms: 2.053875
  type: 'test'
  ...
# Subtest: PR creation publishes and verifies CI before creating the PR
ok 67 - PR creation publishes and verifies CI before creating the PR
  ---
  duration_ms: 2291.552166
  type: 'test'
  ...
# Subtest: main, head or CI proof changes during review stop creation before push or publication
ok 68 - main, head or CI proof changes during review stop creation before push or publication
  ---
  duration_ms: 1230.798458
  type: 'test'
  ...
# Subtest: failed CI, push, signing or verification cannot create or merge a PR
ok 69 - failed CI, push, signing or verification cannot create or merge a PR
  ---
  duration_ms: 5873.423959
  type: 'test'
  ...
# Subtest: merge checks the PR identity, current main and pins the tested head
ok 70 - merge checks the PR identity, current main and pins the tested head
  ---
  duration_ms: 4147.603416
  type: 'test'
  ...
# Subtest: staging status succeeds only when the isolated database and all HTTP endpoints are ready
ok 71 - staging status succeeds only when the isolated database and all HTTP endpoints are ready
  ---
  duration_ms: 12.1855
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when backend is unavailable
ok 72 - staging status reports every service and fails when backend is unavailable
  ---
  duration_ms: 11.050958
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when frontend is unavailable
ok 73 - staging status reports every service and fails when frontend is unavailable
  ---
  duration_ms: 10.846625
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when ocr is unavailable
ok 74 - staging status reports every service and fails when ocr is unavailable
  ---
  duration_ms: 10.832708
  type: 'test'
  ...
# Subtest: staging status checks the named database and still reports HTTP status when its query fails
ok 75 - staging status checks the named database and still reports HTTP status when its query fails
  ---
  duration_ms: 11.118875
  type: 'test'
  ...
# Subtest: staging status fails after reporting every component when the whole environment is stopped
ok 76 - staging status fails after reporting every component when the whole environment is stopped
  ---
  duration_ms: 13.586708
  type: 'test'
  ...
# Subtest: staging status preserves provenance failure and still reports every component
ok 77 - staging status preserves provenance failure and still reports every component
  ---
  duration_ms: 12.436583
  type: 'test'
  ...
# Subtest: staging status preserves lease failure and still reports every component
ok 78 - staging status preserves lease failure and still reports every component
  ---
  duration_ms: 11.491291
  type: 'test'
  ...
# Subtest: staging status retains isolated instance port overrides
ok 79 - staging status retains isolated instance port overrides
  ---
  duration_ms: 13.248333
  type: 'test'
  ...
# Subtest: staging status aggregates managed gateway ready state without deployment
ok 80 - staging status aggregates managed gateway ready state without deployment
  ---
  duration_ms: 13.003583
  type: 'test'
  ...
# Subtest: staging status aggregates managed gateway unavailable state without deployment
ok 81 - staging status aggregates managed gateway unavailable state without deployment
  ---
  duration_ms: 12.573792
  type: 'test'
  ...
# Subtest: Pi-only status preserves its existing uninitialized semantics without running normal staging checks
ok 82 - Pi-only status preserves its existing uninitialized semantics without running normal staging checks
  ---
  duration_ms: 10.9135
  type: 'test'
  ...
# Subtest: health-check preserves Pi-only dispatch and delegated failures
ok 83 - health-check preserves Pi-only dispatch and delegated failures
  ---
  duration_ms: 12.410916
  type: 'test'
  ...
# Subtest: health-check compatibility entry runs the same read-only isolated status checks
ok 84 - health-check compatibility entry runs the same read-only isolated status checks
  ---
  duration_ms: 16.945
  type: 'test'
  ...
# Subtest: health-check forwards only status and preserves the staging hook exit code
ok 85 - health-check forwards only status and preserves the staging hook exit code
  ---
  duration_ms: 6.02725
  type: 'test'
  ...
# Subtest: health compatibility entries delegate checks instead of retaining independent environment or API logic
ok 86 - health compatibility entries delegate checks instead of retaining independent environment or API logic
  ---
  duration_ms: 0.557042
  type: 'test'
  ...
# Subtest: Windows health compatibility quotes its project path and preserves the delegated exit code before popd
ok 87 - Windows health compatibility quotes its project path and preserves the delegated exit code before popd
  ---
  duration_ms: 0.208667
  type: 'test'
  ...
1..87
# tests 87
# suites 0
# pass 87
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 38208.450917
TAP version 13
# Subtest: Unrun/unreviewed cases stay in denominator and prevent pass
ok 1 - Unrun/unreviewed cases stay in denominator and prevent pass
  ---
  duration_ms: 1.09075
  type: 'test'
  ...
# Subtest: Changed evidence or invented citations cannot receive a score
ok 2 - Changed evidence or invented citations cannot receive a score
  ---
  duration_ms: 0.464916
  type: 'test'
  ...
# Subtest: An incorrect answer fails despite otherwise perfect scores
ok 3 - An incorrect answer fails despite otherwise perfect scores
  ---
  duration_ms: 0.184708
  type: 'test'
  ...
# Subtest: Reviewed accuracy and planned denominator are distinct
ok 4 - Reviewed accuracy and planned denominator are distinct
  ---
  duration_ms: 0.228458
  type: 'test'
  ...
# Subtest: Duplicate result cannot inflate accuracy
ok 5 - Duplicate result cannot inflate accuracy
  ---
  duration_ms: 0.071666
  type: 'test'
  ...
# Subtest: Teaching failure cannot be reported as an overall pass
ok 6 - Teaching failure cannot be reported as an overall pass
  ---
  duration_ms: 0.121208
  type: 'test'
  ...
# Subtest: Coach challenge is independently scored with a coach-only denominator
ok 7 - Coach challenge is independently scored with a coach-only denominator
  ---
  duration_ms: 1.121458
  type: 'test'
  ...
# Subtest: Coach challenge review must cite that reply, and missing review stays pending
ok 8 - Coach challenge review must cite that reply, and missing review stays pending
  ---
  duration_ms: 0.223875
  type: 'test'
  ...
# Subtest: live local E2E rejects a stale, dirty, or unlabeled staging build
ok 9 - live local E2E rejects a stale, dirty, or unlabeled staging build
  ---
  duration_ms: 1.492375
  type: 'test'
  ...
# Subtest: local staging ports only accept the declared numeric overrides
ok 10 - local staging ports only accept the declared numeric overrides
  ---
  duration_ms: 2.332416
  type: 'test'
  ...
# Subtest: local target and account API endpoint use one paired managed staging configuration
ok 11 - local target and account API endpoint use one paired managed staging configuration
  ---
  duration_ms: 27.431875
  type: 'test'
  ...
# Subtest: only a managed local staging path and matching isolated database are accepted
ok 12 - only a managed local staging path and matching isolated database are accepted
  ---
  duration_ms: 0.680333
  type: 'test'
  ...
# Subtest: production rejects non-official and insecure targets before any browser call
ok 13 - production rejects non-official and insecure targets before any browser call
  ---
  duration_ms: 2.300209
  type: 'test'
  ...
# Subtest: local tests stay on isolated staging frontend and smoke plan is bounded
ok 14 - local tests stay on isolated staging frontend and smoke plan is bounded
  ---
  duration_ms: 1.100458
  type: 'test'
  ...
# Subtest: production health accepts the public API envelope and rejects a disconnected database
ok 15 - production health accepts the public API envelope and rejects a disconnected database
  ---
  duration_ms: 0.112291
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 15
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 113.536708
TAP version 13
# Subtest: browser has an 18-minute whole-suite watchdog without changing other suites or explicit deadlines
ok 1 - browser has an 18-minute whole-suite watchdog without changing other suites or explicit deadlines
  ---
  duration_ms: 2.998959
  type: 'test'
  ...
# Subtest: whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
ok 2 - whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
  ---
  duration_ms: 881.961583
  type: 'test'
  ...
# Subtest: browser core gate includes vocabulary and lesson animation learner journeys
ok 3 - browser core gate includes vocabulary and lesson animation learner journeys
  ---
  duration_ms: 0.57475
  type: 'test'
  ...
# Subtest: a child that exits without TAP cannot report success
ok 4 - a child that exits without TAP cannot report success
  ---
  duration_ms: 51.630458
  type: 'test'
  ...
# Subtest: strict core gate: passing behavior
ok 5 - strict core gate: passing behavior
  ---
  duration_ms: 93.6535
  type: 'test'
  ...
# Subtest: strict core gate: broken behavior
ok 6 - strict core gate: broken behavior
  ---
  duration_ms: 87.730125
  type: 'test'
  ...
# Subtest: strict core gate: skipped environment
ok 7 - strict core gate: skipped environment
  ---
  duration_ms: 105.100542
  type: 'test'
  ...
# Subtest: strict core gate: empty suite
ok 8 - strict core gate: empty suite
  ---
  duration_ms: 73.715166
  type: 'test'
  ...
# Subtest: strict core gate: syntax error
ok 9 - strict core gate: syntax error
  ---
  duration_ms: 107.886125
  type: 'test'
  ...
# Subtest: strict core gate: exit without TAP
ok 10 - strict core gate: exit without TAP
  ---
  duration_ms: 108.893833
  type: 'test'
  ...
# Subtest: strict core gate: todo
ok 11 - strict core gate: todo
  ---
  duration_ms: 114.679625
  type: 'test'
  ...
# Subtest: 模块浏览器沿用当前环境登记清单，登记用例失败仍阻断
ok 12 - 模块浏览器沿用当前环境登记清单，登记用例失败仍阻断
  ---
  duration_ms: 278.924542
  type: 'test'
  ...
# Subtest: staging identifies the built code and only the snapshot actually recorded after restore
ok 13 - staging identifies the built code and only the snapshot actually recorded after restore
  ---
  duration_ms: 707.153833
  type: 'test'
  ...
# Subtest: staging distinguishes frontend startup source from the backend build and records the checkout tree
ok 14 - staging distinguishes frontend startup source from the backend build and records the checkout tree
  ---
  duration_ms: 624.949666
  type: 'test'
  ...
# Subtest: staging manages gateway launch, loopback health and stop without copying credentials
ok 15 - staging manages gateway launch, loopback health and stop without copying credentials
  ---
  duration_ms: 68.875625
  type: 'test'
  ...
# Subtest: canonical staging configures student citation files in the same private root as immutable textbook sources
ok 16 - canonical staging configures student citation files in the same private root as immutable textbook sources
  ---
  duration_ms: 174.611209
  type: 'test'
  ...
# Subtest: destructive sync failures invalidate the previous restored source and block start, release and inherit
ok 17 - destructive sync failures invalidate the previous restored source and block start, release and inherit
  ---
  duration_ms: 1065.385875
  type: 'test'
  ...
# Subtest: provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path
ok 18 - provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path
  ---
  duration_ms: 264.278041
  type: 'test'
  ...
1..18
# tests 18
# suites 0
# pass 18
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2970.315167
TAP version 13
# Subtest: missing or unreadable restored-source metadata cannot allow ordinary start or inherited start
ok 1 - missing or unreadable restored-source metadata cannot allow ordinary start or inherited start
  ---
  duration_ms: 31.883959
  type: 'test'
  ...
# Subtest: another task and another overlapping worktree cannot take or stop a live lease
ok 2 - another task and another overlapping worktree cannot take or stop a live lease
  ---
  duration_ms: 6.240125
  type: 'test'
  ...
# Subtest: unknown active environment is read-only until explicit metadata-only claim
ok 3 - unknown active environment is read-only until explicit metadata-only claim
  ---
  duration_ms: 3.722917
  type: 'test'
  ...
# Subtest: same Issue can be reused serially and forged or concurrent operation tokens are refused
ok 4 - same Issue can be reused serially and forged or concurrent operation tokens are refused
  ---
  duration_ms: 21.123583
  type: 'test'
  ...
# Subtest: stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data
ok 5 - stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data
  ---
  duration_ms: 45.656334
  type: 'test'
  ...
# Subtest: stopped resources can be released without reserving unused ports forever
ok 6 - stopped resources can be released without reserving unused ports forever
  ---
  duration_ms: 12.726875
  type: 'test'
  ...
# Subtest: empty environment without historical source can still stop and explicitly release its unused reservation
ok 7 - empty environment without historical source can still stop and explicitly release its unused reservation
  ---
  duration_ms: 42.460875
  type: 'test'
  ...
# Subtest: released running database accepts an explicit sync; unexpected app occupation blocks takeover
ok 8 - released running database accepts an explicit sync; unexpected app occupation blocks takeover
  ---
  duration_ms: 7.863625
  type: 'test'
  ...
# Subtest: explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone
ok 9 - explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone
  ---
  duration_ms: 4.376042
  type: 'test'
  ...
# Subtest: frontend migration rejects implicit inheritance, other owners and changes to other resources
ok 10 - frontend migration rejects implicit inheritance, other owners and changes to other resources
  ---
  duration_ms: 16.038541
  type: 'test'
  ...
# Subtest: frontend migration rejects occupied new resources and changed snapshot identity
ok 11 - frontend migration rejects occupied new resources and changed snapshot identity
  ---
  duration_ms: 33.025875
  type: 'test'
  ...
# Subtest: explicitly released environment can change only gateway mode before inherit or sync without stopping PG
ok 12 - explicitly released environment can change only gateway mode before inherit or sync without stopping PG
  ---
  duration_ms: 16.908875
  type: 'test'
  ...
# Subtest: gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity
ok 13 - gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity
  ---
  duration_ms: 14.754291
  type: 'test'
  ...
# Subtest: gateway mode transfer probes old and new gateway resources and rejects either occupied set
ok 14 - gateway mode transfer probes old and new gateway resources and rejects either occupied set
  ---
  duration_ms: 67.622833
  type: 'test'
  ...
# Subtest: owner and instance resource definitions reject empty identity and ambiguous ports
ok 15 - owner and instance resource definitions reject empty identity and ambiguous ports
  ---
  duration_ms: 14.305917
  type: 'test'
  ...
# Subtest: independent instances using the same managed gateway port cannot overlap
ok 16 - independent instances using the same managed gateway port cannot overlap
  ---
  duration_ms: 13.157417
  type: 'test'
  ...
# Subtest: explicit shared gateway mode holds only its independent app resources
ok 17 - explicit shared gateway mode holds only its independent app resources
  ---
  duration_ms: 47.157791
  type: 'test'
  ...
# Subtest: shared gateway shell checks health without starting, claiming or stopping its forwarding
ok 18 - shared gateway shell checks health without starting, claiming or stopping its forwarding
  ---
  duration_ms: 64.590791
  type: 'test'
  ...
# Subtest: shell reserves the managed gateway port and blocks unreadable config before mutations
ok 19 - shell reserves the managed gateway port and blocks unreadable config before mutations
  ---
  duration_ms: 184.271333
  type: 'test'
  ...
# Subtest: CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data
ok 20 - CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data
  ---
  duration_ms: 2638.324541
  type: 'test'
  ...
# Subtest: CLI frontend migration retains child authentication and does not touch the old port occupant
ok 21 - CLI frontend migration retains child authentication and does not touch the old port occupant
  ---
  duration_ms: 1895.933833
  type: 'test'
  ...
# Subtest: CLI status claim only writes ownership metadata and leaves external services untouched
ok 22 - CLI status claim only writes ownership metadata and leaves external services untouched
  ---
  duration_ms: 1374.557584
  type: 'test'
  ...
# Subtest: status from another checkout probes the registered environment labels and shows its actual source
ok 23 - status from another checkout probes the registered environment labels and shows its actual source
  ---
  duration_ms: 1497.258833
  type: 'test'
  ...
# Subtest: probe failures do not classify inaccessible services as absent
ok 24 - probe failures do not classify inaccessible services as absent
  ---
  duration_ms: 403.802209
  type: 'test'
  ...
# Subtest: expired or unreadable records never allow takeover; isolated resource sets can coexist
ok 25 - expired or unreadable records never allow takeover; isolated resource sets can coexist
  ---
  duration_ms: 3.190709
  type: 'test'
  ...
# Subtest: shell hook blocks unowned active services before postgres or stop is invoked
ok 26 - shell hook blocks unowned active services before postgres or stop is invoked
  ---
  duration_ms: 11.79425
  type: 'test'
  ...
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680148603
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680149341
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680149992
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680149992/receipt.json
# 复用同一输入的独立审查通过凭据：/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680149992/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680153517
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680153517/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680155032
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680155032/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680155947
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680156458
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680156458/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / available-model / medium；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680158855
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680158855/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680160057
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680160057/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680161751
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680161751/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680163413
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680163413/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680165127
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680165127/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680166858
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680166858/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680168919
# 复用同一输入的独立审查通过凭据：/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680168919/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680173598
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680173598/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680175185
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680175185/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680176176
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680176176/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680177137
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680177137/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680178342
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680178342/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680179556
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680179556/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680180765
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680180765/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680182217
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680182217/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680183305
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680183305/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680184364
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680184364/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680185397
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680185397/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680186863
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680186863/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680187941
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680187941/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680189134
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680189134/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680190695
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680190695/receipt.json
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680191906
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680192569
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680193135
# 自动启动独立 Standards / Spec 审查：c10b403e50e7b5d1a431283636c64754fda9a1bc；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680193791
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/c10b403e50e7b5d1a431283636c64754fda9a1bc-1792680193791/receipt.json
# 自动启动独立 Standards / Spec 审查：6f78fd32886a82fb05eab48fa4949b2221f8f27d；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/6f78fd32886a82fb05eab48fa4949b2221f8f27d-1792680195242
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/6f78fd32886a82fb05eab48fa4949b2221f8f27d-1792680195242/receipt.json
# 自动启动独立 Standards / Spec 审查：1b21b08832a8a608e9209acdaae29ed99f526724；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/1b21b08832a8a608e9209acdaae29ed99f526724-1792680196585
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/1b21b08832a8a608e9209acdaae29ed99f526724-1792680196585/receipt.json
# 自动启动独立 Standards / Spec 审查：e6d824f68537bd1eaa4949f4d9d06cea9a59a1c7；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/e6d824f68537bd1eaa4949f4d9d06cea9a59a1c7-1792680198028
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/e6d824f68537bd1eaa4949f4d9d06cea9a59a1c7-1792680198028/receipt.json
# 自动启动独立 Standards / Spec 审查：62af00157a65dc7b4779f94305768d715311d2a2；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/62af00157a65dc7b4779f94305768d715311d2a2-1792680199640
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/62af00157a65dc7b4779f94305768d715311d2a2-1792680199640/receipt.json
# 自动启动独立 Standards / Spec 审查：6f8c8797b0f5a7644f4111790c7af04c80340bc2；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/6f8c8797b0f5a7644f4111790c7af04c80340bc2-1792680201265
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/6f8c8797b0f5a7644f4111790c7af04c80340bc2-1792680201265/receipt.json
# 自动启动独立 Standards / Spec 审查：f3f0d6411f9b26dbafd607f7f4bbb1b1429da6a2；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/f3f0d6411f9b26dbafd607f7f4bbb1b1429da6a2-1792680202934
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/f3f0d6411f9b26dbafd607f7f4bbb1b1429da6a2-1792680202934/receipt.json
# 自动启动独立 Standards / Spec 审查：ff3b908b5b8ec92cdd90597392ba453256b2cd99；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/ff3b908b5b8ec92cdd90597392ba453256b2cd99-1792680203763
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/ff3b908b5b8ec92cdd90597392ba453256b2cd99-1792680203763/receipt.json
# 自动启动独立 Standards / Spec 审查：3a87f86f4f3e7c8579d3e2112279971d6373a499；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/3a87f86f4f3e7c8579d3e2112279971d6373a499-1792680213589
# 独立审查通过；凭据 /var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/review-runtime-NYoxGF/.runtime/pr-agent-review/3a87f86f4f3e7c8579d3e2112279971d6373a499-1792680213589/receipt.json
# Subtest: fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt
ok 27 - fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt
  ---
  duration_ms: 68296.237292
  type: 'test'
  ...
# Subtest: timeout kills a reviewer that ignores SIGTERM and waits for it to exit
ok 28 - timeout kills a reviewer that ignores SIGTERM and waits for it to exit
  ---
  duration_ms: 2004.399333
  type: 'test'
  ...
# Subtest: freezes selected protection IDs across Specs and requires an explicit reason for an empty selection
ok 29 - freezes selected protection IDs across Specs and requires an explicit reason for an empty selection
  ---
  duration_ms: 3.58975
  type: 'test'
  ...
# Subtest: covers every behavior unit, including unrelated B in the same file or same hunk as authorized A
ok 30 - covers every behavior unit, including unrelated B in the same file or same hunk as authorized A
  ---
  duration_ms: 0.615834
  type: 'test'
  ...
# Subtest: legitimate supporting code, tests and docs remain possible without expanding the selected AC
ok 31 - legitimate supporting code, tests and docs remain possible without expanding the selected AC
  ---
  duration_ms: 0.136167
  type: 'test'
  ...
# Subtest: missing, duplicated or unverified protected behavior blocks an otherwise passing repaired A
ok 32 - missing, duplicated or unverified protected behavior blocks an otherwise passing repaired A
  ---
  duration_ms: 0.240833
  type: 'test'
  ...
# Subtest: schema and direct runtime validation reject malformed fields rather than trusting CLI success
ok 33 - schema and direct runtime validation reject malformed fields rather than trusting CLI success
  ---
  duration_ms: 0.36625
  type: 'test'
  ...
# Subtest: fixed Git units include Chinese names, deletion, mode-only, binary and empty file changes; context is local and read-only
ok 34 - fixed Git units include Chinese names, deletion, mode-only, binary and empty file changes; context is local and read-only
  ---
  duration_ms: 1204.75625
  type: 'test'
  ...
# Subtest: review selection is explicit and validates input without guessing model availability
ok 35 - review selection is explicit and validates input without guessing model availability
  ---
  duration_ms: 0.656917
  type: 'test'
  ...
# Subtest: explicit CLI binary is an absolute path and is never silently replaced
ok 36 - explicit CLI binary is an absolute path and is never silently replaced
  ---
  duration_ms: 0.139375
  type: 'test'
  ...
# Subtest: review source requires linked Issue, tracked Spec and explicit AC scope
ok 37 - review source requires linked Issue, tracked Spec and explicit AC scope
  ---
  duration_ms: 2.4605
  type: 'test'
  ...
# Subtest: zero process exit or overall pass does not override blockers, missing evidence or stale identity
ok 38 - zero process exit or overall pass does not override blockers, missing evidence or stale identity
  ---
  duration_ms: 2.926708
  type: 'test'
  ...
# Subtest: native hook denies direct PR commands but permits read-only commands and formal entry
ok 39 - native hook denies direct PR commands but permits read-only commands and formal entry
  ---
  duration_ms: 858.411083
  type: 'test'
  ...
# Subtest: installation preserves other hooks and does not create native trust
ok 40 - installation preserves other hooks and does not create native trust
  ---
  duration_ms: 82.990167
  type: 'test'
  ...
# Subtest: in-progress attempts and unpublished submissions never become failed or lost students
ok 41 - in-progress attempts and unpublished submissions never become failed or lost students
  ---
  duration_ms: 14.650791
  type: 'test'
  ...
# Subtest: module visitors, actions and AI calls retain separate units and do not form an invented funnel
ok 42 - module visitors, actions and AI calls retain separate units and do not form an invented funnel
  ---
  duration_ms: 0.273667
  type: 'test'
  ...
# Subtest: identity and content fields from aggregate exports are never copied into a report
ok 43 - identity and content fields from aggregate exports are never copied into a report
  ---
  duration_ms: 1.453
  type: 'test'
  ...
# Subtest: empty cohorts stay unavailable rather than yielding zero percent or top exits
ok 44 - empty cohorts stay unavailable rather than yielding zero percent or top exits
  ---
  duration_ms: 1.54775
  type: 'test'
  ...
# Subtest: missing source or incompatible cohorts reject an apparently valid success report
ok 45 - missing source or incompatible cohorts reject an apparently valid success report
  ---
  duration_ms: 1.141792
  type: 'test'
  ...
# Subtest: collection gaps and unknown deployed version remain visible
ok 46 - collection gaps and unknown deployed version remain visible
  ---
  duration_ms: 3.364584
  type: 'test'
  ...
# Subtest: the command accepts a real dashboard envelope and writes only sanitized reports
ok 47 - the command accepts a real dashboard envelope and writes only sanitized reports
  ---
  duration_ms: 131.944167
  type: 'test'
  ...
# Subtest: offline COPY keeps attempt cohort through later submissions, exclusions and PII private
ok 48 - offline COPY keeps attempt cohort through later submissions, exclusions and PII private
  ---
  duration_ms: 1.783541
  type: 'test'
  ...
# Subtest: snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data
ok 49 - snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data
  ---
  duration_ms: 2.602333
  type: 'test'
  ...
# Subtest: snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials
ok 50 - snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials
  ---
  duration_ms: 471.972541
  type: 'test'
  ...
# Subtest: prepare exports four immutable cases with independent facts and no fabricated review
ok 51 - prepare exports four immutable cases with independent facts and no fabricated review
  ---
  duration_ms: 1.475334
  type: 'test'
  ...
# 已准备4个固定用例：/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-9BJJC2/prepared/teaching-packet.json；真实模型与教师审核未运行。
# 教学回放：pending；教师校准：pending；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-9BJJC2/scored/teaching-report.json
# 教学回放：failed；教师校准：pending；/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/teaching-cli-9BJJC2/failed/teaching-report.json
# Subtest: CLI keeps unrun/controlled evidence pending and blocks a critical failure
ok 52 - CLI keeps unrun/controlled evidence pending and blocks a critical failure
  ---
  duration_ms: 16.311084
  type: 'test'
  ...
# Subtest: correct final grading cannot hide an incorrect explanation of a valid step
ok 53 - correct final grading cannot hide an incorrect explanation of a valid step
  ---
  duration_ms: 0.528375
  type: 'test'
  ...
# Subtest: missing reply or unassessed criteria remains pending, never teaching success
ok 54 - missing reply or unassessed criteria remains pending, never teaching success
  ---
  duration_ms: 0.299916
  type: 'test'
  ...
# Subtest: mismatched suite, duplicated cases and invented review criteria are rejected
ok 55 - mismatched suite, duplicated cases and invented review criteria are rejected
  ---
  duration_ms: 0.635167
  type: 'test'
  ...
# Subtest: only complete real model evidence with a version can pass the replay batch
ok 56 - only complete real model evidence with a version can pass the replay batch
  ---
  duration_ms: 0.706
  type: 'test'
  ...
# Subtest: a reply to another problem cannot count as the fixed replay case
ok 57 - a reply to another problem cannot count as the fixed replay case
  ---
  duration_ms: 0.309042
  type: 'test'
  ...
# Subtest: fixed replay calls the provided seam in order and preserves a failed case without leaking errors
ok 58 - fixed replay calls the provided seam in order and preserves a failed case without leaking errors
  ---
  duration_ms: 2.341
  type: 'test'
  ...
1..58
# tests 58
# suites 0
# pass 58
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 70450.849459
TAP version 13
# Subtest: 提交三个结构化 JSON，保留目标、归档来源与服务端回执
ok 1 - 提交三个结构化 JSON，保留目标、归档来源与服务端回执
  ---
  duration_ms: 18.202583
  type: 'test'
  ...
# Subtest: 题卡指向不同原书时，本地校验失败且不会请求服务器
ok 2 - 题卡指向不同原书时，本地校验失败且不会请求服务器
  ---
  duration_ms: 9.37775
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 旧版本 即使自身 PASS 也不能放行
ok 3 - 同 documentId 的 rawSources 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 1.135291
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 错误原件哈希 即使自身 PASS 也不能放行
ok 4 - 同 documentId 的 rawSources 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.413333
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 缺版本证据 即使自身 PASS 也不能放行
ok 5 - 同 documentId 的 rawSources 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.066
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 缺原件哈希证据 即使自身 PASS 也不能放行
ok 6 - 同 documentId 的 rawSources 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.040208
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 旧版本 即使自身 PASS 也不能放行
ok 7 - 同 documentId 的 sources 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.03825
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 错误原件哈希 即使自身 PASS 也不能放行
ok 8 - 同 documentId 的 sources 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.031875
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 缺版本证据 即使自身 PASS 也不能放行
ok 9 - 同 documentId 的 sources 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.027958
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 缺原件哈希证据 即使自身 PASS 也不能放行
ok 10 - 同 documentId 的 sources 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.028083
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 旧版本 即使自身 PASS 也不能放行
ok 11 - 同 documentId 的 sourceAccess 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.194875
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 错误原件哈希 即使自身 PASS 也不能放行
ok 12 - 同 documentId 的 sourceAccess 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.216167
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 缺版本证据 即使自身 PASS 也不能放行
ok 13 - 同 documentId 的 sourceAccess 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.249167
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 缺原件哈希证据 即使自身 PASS 也不能放行
ok 14 - 同 documentId 的 sourceAccess 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.068125
  type: 'test'
  ...
# Subtest: 引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致
ok 15 - 引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致
  ---
  duration_ms: 0.110458
  type: 'test'
  ...
# Subtest: 每条引用都需要对应访问证据，不能只检查其中一个链接
ok 16 - 每条引用都需要对应访问证据，不能只检查其中一个链接
  ---
  duration_ms: 0.075375
  type: 'test'
  ...
# Subtest: 计划模式列出完整部署与验收阶段，不访问文件或网络
ok 17 - 计划模式列出完整部署与验收阶段，不访问文件或网络
  ---
  duration_ms: 0.732083
  type: 'test'
  ...
# Subtest: CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取
ok 18 - CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取
  ---
  duration_ms: 46.040084
  type: 'test'
  ...
# Subtest: 缺场景、错原书或用例引用其他文档时拒绝 Benchmark
ok 19 - 缺场景、错原书或用例引用其他文档时拒绝 Benchmark
  ---
  duration_ms: 0.725
  type: 'test'
  ...
# Subtest: 即使用例自身报告 PASS，混入其他教材来源也不能放行
ok 20 - 即使用例自身报告 PASS，混入其他教材来源也不能放行
  ---
  duration_ms: 0.225208
  type: 'test'
  ...
# Subtest: 仅完整的模拟场景与同一本书来源全部通过时判定 PASS
ok 21 - 仅完整的模拟场景与同一本书来源全部通过时判定 PASS
  ---
  duration_ms: 0.049667
  type: 'test'
  ...
# Subtest: 服务器原件哈希不一致时停止在文件阶段，不访问生产 API
ok 22 - 服务器原件哈希不一致时停止在文件阶段，不访问生产 API
  ---
  duration_ms: 2.8965
  type: 'test'
  ...
# Subtest: quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐
ok 23 - quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐
  ---
  duration_ms: 1.218875
  type: 'test'
  ...
# Subtest: source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐
ok 24 - source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐
  ---
  duration_ms: 11.706833
  type: 'test'
  ...
# Subtest: 输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED
ok 25 - 输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED
  ---
  duration_ms: 16.364083
  type: 'test'
  ...
# Subtest: 教师 PDF 实际哈希不符 即使正文 detail 正确也失败关闭
ok 26 - 教师 PDF 实际哈希不符 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 2.677458
  type: 'test'
  ...
# Subtest: 教师 PDF 实际版本不符 即使正文 detail 正确也失败关闭
ok 27 - 教师 PDF 实际版本不符 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 1.544583
  type: 'test'
  ...
# Subtest: 教师 PDF 实际版本缺失 即使正文 detail 正确也失败关闭
ok 28 - 教师 PDF 实际版本缺失 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 0.975334
  type: 'test'
  ...
# Subtest: real PostgreSQL: failed promotion rolls back, same generation resumes, revision preserves old version and teacher edits
ok 29 - real PostgreSQL: failed promotion rolls back, same generation resumes, revision preserves old version and teacher edits
  ---
  duration_ms: 6356.806083
  type: 'test'
  ...
# Subtest: package contract rejects missing pages, foreign relations, approval and escaped assets
ok 30 - package contract rejects missing pages, foreign relations, approval and escaped assets
  ---
  duration_ms: 3.879625
  type: 'test'
  ...
# Subtest: schema length constraints block before artifact writing
ok 31 - schema length constraints block before artifact writing
  ---
  duration_ms: 2.070875
  type: 'test'
  ...
# Subtest: bbox tolerance does not normalize text, other numbers or page identity
ok 32 - bbox tolerance does not normalize text, other numbers or page identity
  ---
  duration_ms: 0.770875
  type: 'test'
  ...
# Subtest: local source checksum and realpath checks reject modified files
ok 33 - local source checksum and realpath checks reject modified files
  ---
  duration_ms: 17.404334
  type: 'test'
  ...
# Subtest: file transfer publishes only verified files and resumes after interruption
ok 34 - file transfer publishes only verified files and resumes after interruption
  ---
  duration_ms: 14.299166
  type: 'test'
  ...
# Subtest: transfer hash mismatch and symlink paths never publish bad input
ok 35 - transfer hash mismatch and symlink paths never publish bad input
  ---
  duration_ms: 1.273583
  type: 'test'
  ...
# Subtest: request framing handles arbitrary boundaries and rejects trailing bytes
ok 36 - request framing handles arbitrary boundaries and rejects trailing bytes
  ---
  duration_ms: 0.331583
  type: 'test'
  ...
# Subtest: ready replay goes straight to verify with zero transfers or writes
ok 37 - ready replay goes straight to verify with zero transfers or writes
  ---
  duration_ms: 0.740125
  type: 'test'
  ...
# Subtest: retry transfers only missing assets and fences runtime and target snapshot
ok 38 - retry transfers only missing assets and fences runtime and target snapshot
  ---
  duration_ms: 1.069417
  type: 'test'
  ...
# Subtest: concurrent/busy and failed transfer stop without a database write
ok 39 - concurrent/busy and failed transfer stop without a database write
  ---
  duration_ms: 1.02725
  type: 'test'
  ...
# Subtest: diagnostics redact arbitrary ORM errors and credentials
ok 40 - diagnostics redact arbitrary ORM errors and credentials
  ---
  duration_ms: 0.187333
  type: 'test'
  ...
# Subtest: wrong DB and incompatible runtime are rejected before file inspection
ok 41 - wrong DB and incompatible runtime are rejected before file inspection
  ---
  duration_ms: 0.565375
  type: 'test'
  ...
# Subtest: existing manual edits in an unsealed candidate cannot be overwritten
ok 42 - existing manual edits in an unsealed candidate cannot be overwritten
  ---
  duration_ms: 0.723958
  type: 'test'
  ...
# Subtest: promotion failure rolls back pages; retry resumes same version and ready replay is read-only
ok 43 - promotion failure rolls back pages; retry resumes same version and ready replay is read-only
  ---
  duration_ms: 7.058125
  type: 'test'
  ...
# Subtest: changed teacher text, source or active target prevents successful readback/write
ok 44 - changed teacher text, source or active target prevents successful readback/write
  ---
  duration_ms: 3.74625
  type: 'test'
  ...
# Subtest: readback detects altered private body even if its stored content hash was not updated
ok 45 - readback detects altered private body even if its stored content hash was not updated
  ---
  duration_ms: 4.133583
  type: 'test'
  ...
# Subtest: version-level course binding is protected even when course default KB is unset
ok 46 - version-level course binding is protected even when course default KB is unset
  ---
  duration_ms: 0.706583
  type: 'test'
  ...
# Subtest: preflight contract rejects duplicate/empty section keys, illegal order and oversized book title
ok 47 - preflight contract rejects duplicate/empty section keys, illegal order and oversized book title
  ---
  duration_ms: 1.418334
  type: 'test'
  ...
# Subtest: readback rejects source, display and relationship drift with unchanged body hashes
ok 48 - readback rejects source, display and relationship drift with unchanged body hashes
  ---
  duration_ms: 6.532375
  type: 'test'
  ...
# Subtest: default course binding and stale expected ready pointer block before promotion
ok 49 - default course binding and stale expected ready pointer block before promotion
  ---
  duration_ms: 7.998917
  type: 'test'
  ...
# Subtest: metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes
ok 50 - metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes
  ---
  duration_ms: 1.562958
  type: 'test'
  ...
1..50
# tests 50
# suites 0
# pass 50
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 6412.614791
TAP version 13
# Subtest: Pi upgrade restores old service after cleanup failure
ok 1 - Pi upgrade restores old service after cleanup failure
  ---
  duration_ms: 678.641166
  type: 'test'
  ...
# Subtest: Pi upgrade restores old service after backup failure
ok 2 - Pi upgrade restores old service after backup failure
  ---
  duration_ms: 472.522916
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1187.624209
TAP version 13
# Subtest: backup and preflight precede maintenance; stop precedes SQL and recording
ok 1 - backup and preflight precede maintenance; stop precedes SQL and recording
  ---
  duration_ms: 1.713291
  type: 'test'
  ...
# Subtest: failure at verifyBackup does not continue or restart old code
ok 2 - failure at verifyBackup does not continue or restart old code
  ---
  duration_ms: 0.332208
  type: 'test'
  ...
# Subtest: failure at preflight does not continue or restart old code
ok 3 - failure at preflight does not continue or restart old code
  ---
  duration_ms: 0.054625
  type: 'test'
  ...
# Subtest: failure at stop does not continue or restart old code
ok 4 - failure at stop does not continue or restart old code
  ---
  duration_ms: 0.048041
  type: 'test'
  ...
# Subtest: failure at apply does not continue or restart old code
ok 5 - failure at apply does not continue or restart old code
  ---
  duration_ms: 0.041709
  type: 'test'
  ...
# Subtest: failure at resolve does not continue or restart old code
ok 6 - failure at resolve does not continue or restart old code
  ---
  duration_ms: 0.132292
  type: 'test'
  ...
# Subtest: completed release does not repeat namespace exchange
ok 7 - completed release does not repeat namespace exchange
  ---
  duration_ms: 0.134667
  type: 'test'
  ...
# Subtest: only the known frozen legacy projection failure is reset before continuing
ok 8 - only the known frozen legacy projection failure is reset before continuing
  ---
  duration_ms: 0.117083
  type: 'test'
  ...
# Subtest: an unrelated failed migration remains blocked
ok 9 - an unrelated failed migration remains blocked
  ---
  duration_ms: 0.199292
  type: 'test'
  ...
# Subtest: committed SQL without migration receipt fails closed rather than exchanging again
ok 10 - committed SQL without migration receipt fails closed rather than exchanging again
  ---
  duration_ms: 0.240458
  type: 'test'
  ...
# Subtest: actual release rollback keeps maintenance and never restores/restarts the old application
ok 11 - actual release rollback keeps maintenance and never restores/restarts the old application
  ---
  duration_ms: 15.360542
  type: 'test'
  ...
1..11
# tests 11
# suites 0
# pass 11
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 74.90025
TAP version 13
# Subtest: a frontend-only release archive reproduces the missing public type dependency
ok 1 - a frontend-only release archive reproduces the missing public type dependency
  ---
  duration_ms: 814.346875
  type: 'test'
  ...
# Subtest: the actual frontend release archive resolves external imports without backend runtime or private inputs
ok 2 - the actual frontend release archive resolves external imports without backend runtime or private inputs
  ---
  duration_ms: 525.611167
  type: 'test'
  ...
# Subtest: gateway npm test runs with only the files actually copied into its Docker image
ok 3 - gateway npm test runs with only the files actually copied into its Docker image
  ---
  duration_ms: 2152.814416
  type: 'test'
  ...
# Subtest: chat backend parsing normalizes quotes, whitespace, and case
ok 4 - chat backend parsing normalizes quotes, whitespace, and case
  ---
  duration_ms: 36.656209
  type: 'test'
  ...
# Subtest: chat backend defaults to direct and rejects unsupported values
ok 5 - chat backend defaults to direct and rejects unsupported values
  ---
  duration_ms: 77.347875
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2201.491708
TAP version 13
# Subtest: speech diagnostics distinguish known WAV and download failures
ok 1 - speech diagnostics distinguish known WAV and download failures
  ---
  duration_ms: 1.067334
  type: 'test'
  ...
# Subtest: speech diagnostics never echo arbitrary provider messages or codes
ok 2 - speech diagnostics never echo arbitrary provider messages or codes
  ---
  duration_ms: 0.081625
  type: 'test'
  ...
# Subtest: speech diagnostics run when the immutable release is invoked through current symlink
ok 3 - speech diagnostics run when the immutable release is invoked through current symlink
  ---
  duration_ms: 26.844625
  type: 'test'
  ...
# Subtest: WAV structural diagnostics only emit bounded integer metadata
ok 4 - WAV structural diagnostics only emit bounded integer metadata
  ---
  duration_ms: 0.145292
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 63.239792
TAP version 13
# Subtest: explicit all/off and ordinary keep; credentials stay at the gateway
ok 1 - explicit all/off and ordinary keep; credentials stay at the gateway
  ---
  duration_ms: 173.083916
  type: 'test'
  ...
# Subtest: ordinary domestic releases close optional voice configuration stdin
ok 2 - ordinary domestic releases close optional voice configuration stdin
  ---
  duration_ms: 0.152291
  type: 'test'
  ...
# Subtest: one DashScope key provisions the domestic gateway and binds only its access secret to the business service
ok 3 - one DashScope key provisions the domestic gateway and binds only its access secret to the business service
  ---
  duration_ms: 72.335625
  type: 'test'
  ...
# Subtest: domestic gateway provisioning fails closed without the one required provider key
ok 4 - domestic gateway provisioning fails closed without the one required provider key
  ---
  duration_ms: 47.297792
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 208.525917
AI 网关发布失败，回滚到: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.G3o3OGkSAe/releases/old-release
AI 网关发布失败，回滚到: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.G3o3OGkSAe/releases/old-release
AI 网关回滚后的可用性探针失败，服务需要人工介入
旧网关发布缺少可核对的回滚清单: /private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/tmp.G3o3OGkSAe/releases/legacy-release/runtime.env；请先从该旧版本及实际配置恢复清单
AI 网关启动健康检查失败
ai-gateway release rollback contract passed
TAP version 13
# Subtest: CI 只在本地执行，不恢复已删除的云端测试工作流
ok 1 - CI 只在本地执行，不恢复已删除的云端测试工作流
  ---
  duration_ms: 0.510417
  type: 'test'
  ...
# Subtest: 生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明
ok 2 - 生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明
  ---
  duration_ms: 3.363042
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 778.103

````

### .runtime/local-ci/20261023-090425-31632/plan.json

原文件 SHA256：`6406bb544ce96315fbc9a912f2ff4f4263fcd74e9eb24c1e3e93c0a1a19d2d2c`；以下仅脱敏本机路径，保留内容及失败。

````json
{"scope":"docs","components":["docs"],"base":"935c259e3e944b1799a7e111f9a31421af6b8f02","source":"local","files":["PROJECT_LOG.md","docs/agents/pr-review-lessons.md","docs/specs/2026-10-22-pr-review-lessons.md"]}

````

### .runtime/local-ci/20261023-090425-31632/summary.txt

原文件 SHA256：`bc21266e52c09d1e893326a7eefa33cbc533d2df8afaed158db0980ab9072747`；以下仅脱敏本机路径，保留内容及失败。

````text
PASS repository-safety
PASS whitespace

````

### .runtime/local-ci/20261023-090425-31632/repository-safety.log

原文件 SHA256：`e2fa9269299001b91e85a5f953d55098505d87939c213faa56dfc455a53a9b8d`；以下仅脱敏本机路径，保留内容及失败。

````text
✅ 仓库安全检查通过

````

### .runtime/local-ci/20261023-090425-31632/whitespace.log

原文件 SHA256：`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`；以下仅脱敏本机路径，保留内容及失败。

````text

````

935c259e 的 config 各 TAP 终结块合计 285 项，285 pass，0 fail/skip/cancel；6f538f97 只变化文档，scripts 文件字节保持，默认 docs 通过。未重跑历史业务、全量 CI 或全仓文档审计。

## 2026-10-23 当前主干集成版本的完整配置 CI

执行对象：HEAD `85df35f51f200b60d2ca8136baea5fe8adc47b71`，tree `cdae546f84831420cef3942daaa1dde29326fac9`，main/base `a95ddd819cba014b99f990a0c825b3df90bfb30a`。`bash scripts/local-ci.sh` 退出 0，`bash scripts/local-ci.sh --verify` 退出 0；配置原始 TAP 共 299 项通过、零失败/跳过/取消。此前同版本正式 Standards 因本报告尚未进入快照而 not_verified，Spec 被优雅中断；本次只补证，之后文档提交的 docs 原始检查完整记录到 #1078，不把旧 SHA 或中断审查记作通过。

### .runtime/local-ci/20261023-211849-120/plan.json

原文件 1016 bytes；SHA256：`3ae653f4ef23c5045af177a0e4724e06a0ec3cb0a93a3bfed40c20eac11e1b4f`。以下完整保留原始结果，仅替换本机路径。

````json
{"scope":"partial","components":["config"],"base":"a95ddd819cba014b99f990a0c825b3df90bfb30a","source":"unverified","files":["AGENTS.md","CLAUDE_MAP.md","PROJECT_LOG.md","TESTS.md","docs/acceptance/issue1078-pr-review/README.md","docs/acceptance/issue1078-pr-review/baseline.md","docs/acceptance/issue1078-pr-review/ci.md","docs/acceptance/issue1078-pr-review/first-review.md","docs/acceptance/issue1078-pr-review/live-model.md","docs/acceptance/issue1078-pr-review/reading-order.md","docs/agents/pr-agent-review.md","docs/agents/pr-review-lessons.md","docs/agents/spec-contract.md","docs/specs/2026-10-22-pr-review-lessons.md","scripts/local-ci-plan.mjs","scripts/pr-agent-review.mjs","scripts/test/local-ci-plan.spec.mjs","scripts/test/pr-agent-review-runtime.spec.mjs","scripts/test/pr-agent-review-scope.spec.mjs","scripts/test/pr-agent-review.spec.mjs"],"baselineVerified":false,"reason":"已知变更按实际影响执行部分 CI；缺少可信基线，仅证明列出的组件，不覆盖未检查范围。"}

````

### .runtime/local-ci/20261023-211849-120/summary.txt

原文件 63 bytes；SHA256：`d47bd1e83d46720f42974992c25946463429405fce31d99f4197a76557c33cb0`。以下完整保留原始结果，仅替换本机路径。

````text
PASS repository-safety
PASS install-backend
PASS configuration

````

### .runtime/local-ci/20261023-211849-120/repository-safety.log

原文件 29 bytes；SHA256：`e2fa9269299001b91e85a5f953d55098505d87939c213faa56dfc455a53a9b8d`。以下完整保留原始结果，仅替换本机路径。

````text
✅ 仓库安全检查通过

````

### .runtime/local-ci/20261023-211849-120/install-backend.log

原文件 28 bytes；SHA256：`45934f04368b04e2168f73f08165319638b7a623415ce550b630778b0d55a07c`。以下完整保留原始结果，仅替换本机路径。

````text
复用 backend 锁定依赖

````

### .runtime/local-ci/20261023-211849-120/configuration.log

原文件 91435 bytes；SHA256：`fdc9bff8f1cc7d7b2f514df4e97a78d3301403af682f3458753b5d04c7e4d322`。以下完整保留原始结果，仅替换本机路径。

````text
TAP version 13
# Subtest: requires evidence, not a generic completed comment
ok 1 - requires evidence, not a generic completed comment
  ---
  duration_ms: 1.420625
  type: 'test'
  ...
# Subtest: accepts exact approved record with real path evidence
ok 2 - accepts exact approved record with real path evidence
  ---
  duration_ms: 0.51375
  type: 'test'
  ...
# Subtest: rejects body/title changes and edited record after approval
ok 3 - rejects body/title changes and edited record after approval
  ---
  duration_ms: 0.129375
  type: 'test'
  ...
# Subtest: rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations
ok 4 - rejects unauthorized, bot, old SHA, wrong evidence ID and ambiguous confirmations
  ---
  duration_ms: 1.088708
  type: 'test'
  ...
# Subtest: latest malformed or null record cannot fall back to old approval
ok 5 - latest malformed or null record cannot fall back to old approval
  ---
  duration_ms: 0.24125
  type: 'test'
  ...
# Subtest: rejects failed/skipped tests, remaining work and mock-only functional checks
ok 6 - rejects failed/skipped tests, remaining work and mock-only functional checks
  ---
  duration_ms: 0.17675
  type: 'test'
  ...
# Subtest: rejects local file evidence and self/cyclic immediate parent
ok 7 - rejects local file evidence and self/cyclic immediate parent
  ---
  duration_ms: 0.111709
  type: 'test'
  ...
# Subtest: cancellation requires reason, fresh human approval and not_planned closure
ok 8 - cancellation requires reason, fresh human approval and not_planned closure
  ---
  duration_ms: 0.074083
  type: 'test'
  ...
# Subtest: missing evidence reopens and always records a reason
ok 9 - missing evidence reopens and always records a reason
  ---
  duration_ms: 0.511083
  type: 'test'
  ...
# Subtest: failed trusted CI reopens even with human approval
ok 10 - failed trusted CI reopens even with human approval
  ---
  duration_ms: 0.357834
  type: 'test'
  ...
# Subtest: successful closure audits and updates parent once; duplicate delivery is idempotent
ok 11 - successful closure audits and updates parent once; duplicate delivery is idempotent
  ---
  duration_ms: 0.210459
  type: 'test'
  ...
# Subtest: read-only preflight provides body hash without any mutations
ok 12 - read-only preflight provides body hash without any mutations
  ---
  duration_ms: 0.051166
  type: 'test'
  ...
# Subtest: already reopened issue never gets closed automatically
ok 13 - already reopened issue never gets closed automatically
  ---
  duration_ms: 0.040875
  type: 'test'
  ...
# Subtest: concurrent record replacement invalidates the original verification
ok 14 - concurrent record replacement invalidates the original verification
  ---
  duration_ms: 0.076708
  type: 'test'
  ...
# Subtest: PR numbers are ignored
ok 15 - PR numbers are ignored
  ---
  duration_ms: 0.034209
  type: 'test'
  ...
# Subtest: only explicit checklists, including checked and same-repo links
ok 16 - only explicit checklists, including checked and same-repo links
  ---
  duration_ms: 0.878708
  type: 'test'
  ...
# Subtest: discovers reverse parent from maintainer comments even if child omitted parents
ok 17 - discovers reverse parent from maintainer comments even if child omitted parents
  ---
  duration_ms: 0.524291
  type: 'test'
  ...
# Subtest: ignores outsider comments and checklist PR references
ok 18 - ignores outsider comments and checklist PR references
  ---
  duration_ms: 0.864708
  type: 'test'
  ...
# Subtest: native parent and descendants work without any Markdown
ok 19 - native parent and descendants work without any Markdown
  ---
  duration_ms: 0.407042
  type: 'test'
  ...
# Subtest: checked checkbox cannot replace actual state or acceptance
ok 20 - checked checkbox cannot replace actual state or acceptance
  ---
  duration_ms: 0.427
  type: 'test'
  ...
# Subtest: valid acceptance and actual gate audit count as completed; body edits revoke it
ok 21 - valid acceptance and actual gate audit count as completed; body edits revoke it
  ---
  duration_ms: 0.604084
  type: 'test'
  ...
# Subtest: human text impersonating audit is not trusted
ok 22 - human text impersonating audit is not trusted
  ---
  duration_ms: 0.184208
  type: 'test'
  ...
# Subtest: reopened child reopens completed parent and refreshes single map comment
ok 23 - reopened child reopens completed parent and refreshes single map comment
  ---
  duration_ms: 0.561542
  type: 'test'
  ...
# Subtest: cancelled parent is not reopened as if delivered
ok 24 - cancelled parent is not reopened as if delivered
  ---
  duration_ms: 0.464958
  type: 'test'
  ...
# Subtest: cycles and cross-repository native children fail instead of silently completing
ok 25 - cycles and cross-repository native children fail instead of silently completing
  ---
  duration_ms: 1.272417
  type: 'test'
  ...
# Subtest: closed parent with its own approval is rejected for unfinished child
ok 26 - closed parent with its own approval is rejected for unfinished child
  ---
  duration_ms: 0.552666
  type: 'test'
  ...
# Subtest: graph API failure cannot accept a closed issue
ok 27 - graph API failure cannot accept a closed issue
  ---
  duration_ms: 0.210708
  type: 'test'
  ...
# Subtest: read-only map preflight never edits parent or child
ok 28 - read-only map preflight never edits parent or child
  ---
  duration_ms: 0.142334
  type: 'test'
  ...
# Subtest: removing a legacy task list clears stale map instead of retaining old blockers
ok 29 - removing a legacy task list clears stale map instead of retaining old blockers
  ---
  duration_ms: 0.262458
  type: 'test'
  ...
1..29
# tests 29
# suites 0
# pass 29
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 80.005375
TAP version 13
# Subtest: CI binds success to a clean commit and fails closed after a failed rerun
ok 1 - CI binds success to a clean commit and fails closed after a failed rerun
  ---
  duration_ms: 37830.802833
  type: 'test'
  ...
# Subtest: composite deployment action delegates to the shared trusted-proof gate
ok 2 - composite deployment action delegates to the shared trusted-proof gate
  ---
  duration_ms: 0.369
  type: 'test'
  ...
# Subtest: coverage binds the real Git diff, components and tested tree
ok 3 - coverage binds the real Git diff, components and tested tree
  ---
  duration_ms: 1010.004292
  type: 'test'
  ...
# Subtest: Codex hook blocks full CI before execution across worktrees
ok 4 - Codex hook blocks full CI before execution across worktrees
  ---
  duration_ms: 2738.7385
  type: 'test'
  ...
# Subtest: dependency cache reuses unchanged installs and invalidates changed or missing locks
ok 5 - dependency cache reuses unchanged installs and invalidates changed or missing locks
  ---
  duration_ms: 1076.850333
  type: 'test'
  ...
# Subtest: textbook changes select a nonempty textbook suite while shared services retain backend coverage
ok 6 - textbook changes select a nonempty textbook suite while shared services retain backend coverage
  ---
  duration_ms: 161.139291
  type: 'test'
  ...
# Subtest: photo and wrongbook changes select their business chain, not whole components
ok 7 - photo and wrongbook changes select their business chain, not whole components
  ---
  duration_ms: 0.298333
  type: 'test'
  ...
# Subtest: photo and wrongbook UI changes always retain the voice browser regression gate
ok 8 - photo and wrongbook UI changes always retain the voice browser regression gate
  ---
  duration_ms: 5.204
  type: 'test'
  ...
# Subtest: module includes database, shared contracts and browser cases but excludes unrelated suites
ok 9 - module includes database, shared contracts and browser cases but excludes unrelated suites
  ---
  duration_ms: 1.479708
  type: 'test'
  ...
# Subtest: supervisor selects module files, preserves builds and clears external selection
ok 10 - supervisor selects module files, preserves builds and clears external selection
  ---
  duration_ms: 0.448209
  type: 'test'
  ...
# Subtest: isolated PostgreSQL runner only appends learning-report e2e for a selected report suite
ok 11 - isolated PostgreSQL runner only appends learning-report e2e for a selected report suite
  ---
  duration_ms: 0.323333
  type: 'test'
  ...
# Subtest: module coverage cannot certify another module or the whole component
ok 12 - module coverage cannot certify another module or the whole component
  ---
  duration_ms: 192.702
  type: 'test'
  ...
# Subtest: shared policy stops old worktrees from rerunning a whole component for module-only edits
ok 13 - shared policy stops old worktrees from rerunning a whole component for module-only edits
  ---
  duration_ms: 0.241667
  type: 'test'
  ...
# Subtest: real component runners execute only selected files and reject empty or failed selections
ok 14 - real component runners execute only selected files and reject empty or failed selections
  ---
  duration_ms: 750.082334
  type: 'test'
  ...
# Subtest: only the registered textbook tab visual evidence is documentation
ok 15 - only the registered textbook tab visual evidence is documentation
  ---
  duration_ms: 4.346625
  type: 'test'
  ...
# Subtest: core learning runner and its regression tests belong to config CI
ok 16 - core learning runner and its regression tests belong to config CI
  ---
  duration_ms: 0.161459
  type: 'test'
  ...
# Subtest: quality tools stay in config while runtime and unknown changes retain their actual scope
ok 17 - quality tools stay in config while runtime and unknown changes retain their actual scope
  ---
  duration_ms: 0.404333
  type: 'test'
  ...
# Subtest: read-aloud exception allows only one version literal and retains every other byte
ok 18 - read-aloud exception allows only one version literal and retains every other byte
  ---
  duration_ms: 0.600875
  type: 'test'
  ...
# Subtest: planner verifies the complete working tree diff against the real baseline
ok 19 - planner verifies the complete working tree diff against the real baseline
  ---
  duration_ms: 491.0525
  type: 'test'
  ...
# Subtest: documentation and CI configuration avoid business regression
ok 20 - documentation and CI configuration avoid business regression
  ---
  duration_ms: 0.214
  type: 'test'
  ...
# Subtest: \#1066 registers only exact synthetic review evidence without narrowing business gates
ok 21 - \#1066 registers only exact synthetic review evidence without narrowing business gates
  ---
  duration_ms: 0.171083
  type: 'test'
  ...
# Subtest: fixed English visual evidence is documentation without exempting unknown files or runtime edits
ok 22 - fixed English visual evidence is documentation without exempting unknown files or runtime edits
  ---
  duration_ms: 0.099125
  type: 'test'
  ...
# Subtest: \#1055 registers only inspected synthetic card evidence and preserves business scope
ok 23 - \#1055 registers only inspected synthetic card evidence and preserves business scope
  ---
  duration_ms: 0.241166
  type: 'test'
  ...
# Subtest: \#984 textbook review evidence allows only the committed redacted readback and screenshots
ok 24 - \#984 textbook review evidence allows only the committed redacted readback and screenshots
  ---
  duration_ms: 0.653708
  type: 'test'
  ...
# Subtest: \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
ok 25 - \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
  ---
  duration_ms: 0.307334
  type: 'test'
  ...
# Subtest: health compatibility and staging status tests use config checks without weakening deployment scope
ok 26 - health compatibility and staging status tests use config checks without weakening deployment scope
  ---
  duration_ms: 0.136084
  type: 'test'
  ...
# Subtest: report storage runtime config is critical; named database runners execute backend checks
ok 27 - report storage runtime config is critical; named database runners execute backend checks
  ---
  duration_ms: 0.404083
  type: 'test'
  ...
# Subtest: isolated component changes select the component gate
ok 28 - isolated component changes select the component gate
  ---
  duration_ms: 0.076
  type: 'test'
  ...
# Subtest: photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files
ok 29 - photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files
  ---
  duration_ms: 0.062625
  type: 'test'
  ...
# Subtest: diagram prompt-only changes select the constrained prompt gate
ok 30 - diagram prompt-only changes select the constrained prompt gate
  ---
  duration_ms: 0.03725
  type: 'test'
  ...
# Subtest: vocabulary changes select the affected component gate
ok 31 - vocabulary changes select the affected component gate
  ---
  duration_ms: 0.425458
  type: 'test'
  ...
# Subtest: \#650 partial exception matches only reviewed contents and rejects widened scope
ok 32 - \#650 partial exception matches only reviewed contents and rejects widened scope
  ---
  duration_ms: 145.255625
  type: 'test'
  ...
# Subtest: textbook ingestion maps only textbook-owned changes to textbook plus config CI
ok 33 - textbook ingestion maps only textbook-owned changes to textbook plus config CI
  ---
  duration_ms: 0.626416
  type: 'test'
  ...
# Subtest: shared, schema and dependency changes select components; unknown paths block
ok 34 - shared, schema and dependency changes select components; unknown paths block
  ---
  duration_ms: 0.249542
  type: 'test'
  ...
# Subtest: frontend archive release and its regression test select config without exempting adjacent deployment files
ok 35 - frontend archive release and its regression test select config without exempting adjacent deployment files
  ---
  duration_ms: 0.105375
  type: 'test'
  ...
# Subtest: reviewed release probe scripts select configuration without widening unknown deployment files
ok 36 - reviewed release probe scripts select configuration without widening unknown deployment files
  ---
  duration_ms: 0.496875
  type: 'test'
  ...
# Subtest: fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
ok 37 - fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
  ---
  duration_ms: 0.103584
  type: 'test'
  ...
# Subtest: diagram exception checks literal contents, never trusts the service path
ok 38 - diagram exception checks literal contents, never trusts the service path
  ---
  duration_ms: 0.82025
  type: 'test'
  ...
# Subtest: reviewed chat lifecycle module uses frontend gate without exempting shared contracts
ok 39 - reviewed chat lifecycle module uses frontend gate without exempting shared contracts
  ---
  duration_ms: 0.199041
  type: 'test'
  ...
# Subtest: actual diagram sources narrow only named literals and preserve surrounding instructions
ok 40 - actual diagram sources narrow only named literals and preserve surrounding instructions
  ---
  duration_ms: 1.83475
  type: 'test'
  ...
# Subtest: planner validates prompt changes against Git, including untracked and deleted services
ok 41 - planner validates prompt changes against Git, including untracked and deleted services
  ---
  duration_ms: 650.051459
  type: 'test'
  ...
# Subtest: ordinary student, API, router and backend feature changes stay component-scoped
ok 42 - ordinary student, API, router and backend feature changes stay component-scoped
  ---
  duration_ms: 0.123541
  type: 'test'
  ...
# Subtest: security and nested public contracts retain affected component gates
ok 43 - security and nested public contracts retain affected component gates
  ---
  duration_ms: 0.049125
  type: 'test'
  ...
# Subtest: RBAC services, controllers and DTOs require backend and frontend CI
ok 44 - RBAC services, controllers and DTOs require backend and frontend CI
  ---
  duration_ms: 0.037875
  type: 'test'
  ...
# Subtest: \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
ok 45 - \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
  ---
  duration_ms: 2902.093
  type: 'test'
  ...
# Subtest: Pi container and staging configuration require backend and config checks
ok 46 - Pi container and staging configuration require backend and config checks
  ---
  duration_ms: 0.227583
  type: 'test'
  ...
# Subtest: only versioned Unit 1 final media is registered as frontend impact
ok 47 - only versioned Unit 1 final media is registered as frontend impact
  ---
  duration_ms: 0.141334
  type: 'test'
  ...
# Subtest: photo reference integration narrows only exact additions in shared entrypoints
ok 48 - photo reference integration narrows only exact additions in shared entrypoints
  ---
  duration_ms: 0.185416
  type: 'test'
  ...
# Subtest: \#984 Grade 9 code evidence registers only the inspected artifact paths
ok 49 - \#984 Grade 9 code evidence registers only the inspected artifact paths
  ---
  duration_ms: 0.238458
  type: 'test'
  ...
# Subtest: shared hook verifies the pushing worktree and reuses its partial proof
ok 50 - shared hook verifies the pushing worktree and reuses its partial proof
  ---
  duration_ms: 1458.981209
  type: 'test'
  ...
# Subtest: pre-push stops before unverified full CI and only starts an eligible partial plan
ok 51 - pre-push stops before unverified full CI and only starts an eligible partial plan
  ---
  duration_ms: 1155.709209
  type: 'test'
  ...
# Subtest: a database migration without a verified baseline plans backend partial CI
ok 52 - a database migration without a verified baseline plans backend partial CI
  ---
  duration_ms: 1029.758083
  type: 'test'
  ...
# Subtest: reuse full local evidence across worktrees and equal trees without remote status
ok 53 - reuse full local evidence across worktrees and equal trees without remote status
  ---
  duration_ms: 6283.703959
  type: 'test'
  ...
# Subtest: task branch uses its local main ancestor without rechecking older migrations
ok 54 - task branch uses its local main ancestor without rechecking older migrations
  ---
  duration_ms: 782.855833
  type: 'test'
  ...
# Subtest: release protection audit validates tag coverage, bypasses, reviewers and deployment sources
ok 55 - release protection audit validates tag coverage, bypasses, reviewers and deployment sources
  ---
  duration_ms: 7766.618875
  type: 'test'
  ...
# Subtest: different work directories serialize and release the shared lock
ok 56 - different work directories serialize and release the shared lock
  ---
  duration_ms: 1100.591667
  type: 'test'
  ...
# Subtest: cancellation reaps the worker before admitting the next run
ok 57 - cancellation reaps the worker before admitting the next run
  ---
  duration_ms: 218.4095
  type: 'test'
  ...
# Subtest: Ctrl+C reaps the worker and releases the lock
ok 58 - Ctrl+C reaps the worker and releases the lock
  ---
  duration_ms: 107.635333
  type: 'test'
  ...
# Subtest: cancellation reaps a descendant that ignores TERM before releasing the lock
ok 59 - cancellation reaps a descendant that ignores TERM before releasing the lock
  ---
  duration_ms: 2490.602333
  type: 'test'
  ...
# Subtest: failed workers release the lock for a later run
ok 60 - failed workers release the lock for a later run
  ---
  duration_ms: 146.600875
  type: 'test'
  ...
# Subtest: cancellation revokes a pending local-ci success credential
ok 61 - cancellation revokes a pending local-ci success credential
  ---
  duration_ms: 109.3095
  type: 'test'
  ...
# Subtest: a stale lock is retained instead of starting another heavy run
ok 62 - a stale lock is retained instead of starting another heavy run
  ---
  duration_ms: 133.852
  type: 'test'
  ...
# Subtest: configuration checks use their own serial queue; mixed business checks still wait
ok 63 - configuration checks use their own serial queue; mixed business checks still wait
  ---
  duration_ms: 1045.381125
  type: 'test'
  ...
# Subtest: signing preflight validates existing configuration without emitting a proof or key
ok 64 - signing preflight validates existing configuration without emitting a proof or key
  ---
  duration_ms: 417.241
  type: 'test'
  ...
# Subtest: trusted proof is bound to repository, SHA, tree, scope, runner and expiry
ok 65 - trusted proof is bound to repository, SHA, tree, scope, runner and expiry
  ---
  duration_ms: 5.588791
  type: 'test'
  ...
# Subtest: deployment rejects a self-reported local-ci success without trusted proof
ok 66 - deployment rejects a self-reported local-ci success without trusted proof
  ---
  duration_ms: 1838.531291
  type: 'test'
  ...
# Subtest: read-aloud proof requires explicit signer scope permission and retains signature binding
ok 67 - read-aloud proof requires explicit signer scope permission and retains signature binding
  ---
  duration_ms: 1.342458
  type: 'test'
  ...
# Subtest: PR creation publishes and verifies CI before creating the PR
ok 68 - PR creation publishes and verifies CI before creating the PR
  ---
  duration_ms: 2377.6095
  type: 'test'
  ...
# Subtest: main, head or CI proof changes during review stop creation before push or publication
ok 69 - main, head or CI proof changes during review stop creation before push or publication
  ---
  duration_ms: 1968.545334
  type: 'test'
  ...
# Subtest: failed CI, push, signing or verification cannot create or merge a PR
ok 70 - failed CI, push, signing or verification cannot create or merge a PR
  ---
  duration_ms: 7553.544541
  type: 'test'
  ...
# Subtest: merge checks the PR identity, current main and pins the tested head
ok 71 - merge checks the PR identity, current main and pins the tested head
  ---
  duration_ms: 5144.349041
  type: 'test'
  ...
# Subtest: explicit local snapshot is privately copied and inspected after SHA256 verification
ok 72 - explicit local snapshot is privately copied and inspected after SHA256 verification
  ---
  duration_ms: 84.827542
  type: 'test'
  ...
# Subtest: invalid local snapshot fails before archive or database consumption: relative path
ok 73 - invalid local snapshot fails before archive or database consumption: relative path
  ---
  duration_ms: 18.520042
  type: 'test'
  ...
# Subtest: invalid local snapshot fails before archive or database consumption: missing hash
ok 74 - invalid local snapshot fails before archive or database consumption: missing hash
  ---
  duration_ms: 28.934916
  type: 'test'
  ...
# Subtest: invalid local snapshot fails before archive or database consumption: malformed hash
ok 75 - invalid local snapshot fails before archive or database consumption: malformed hash
  ---
  duration_ms: 12.172125
  type: 'test'
  ...
# Subtest: invalid local snapshot fails before archive or database consumption: hash mismatch
ok 76 - invalid local snapshot fails before archive or database consumption: hash mismatch
  ---
  duration_ms: 40.246792
  type: 'test'
  ...
# Subtest: matching hash cannot admit an invalid PostgreSQL archive
ok 77 - matching hash cannot admit an invalid PostgreSQL archive
  ---
  duration_ms: 39.568583
  type: 'test'
  ...
# Subtest: staging overrides inherited photo layout endpoints with its isolated OCR port
ok 78 - staging overrides inherited photo layout endpoints with its isolated OCR port
  ---
  duration_ms: 26.052792
  type: 'test'
  ...
# Subtest: staging status succeeds only when the isolated database and all HTTP endpoints are ready
ok 79 - staging status succeeds only when the isolated database and all HTTP endpoints are ready
  ---
  duration_ms: 30.862042
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when backend is unavailable
ok 80 - staging status reports every service and fails when backend is unavailable
  ---
  duration_ms: 26.058583
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when frontend is unavailable
ok 81 - staging status reports every service and fails when frontend is unavailable
  ---
  duration_ms: 24.449083
  type: 'test'
  ...
# Subtest: staging status reports every service and fails when ocr is unavailable
ok 82 - staging status reports every service and fails when ocr is unavailable
  ---
  duration_ms: 31.380792
  type: 'test'
  ...
# Subtest: staging status checks the named database and still reports HTTP status when its query fails
ok 83 - staging status checks the named database and still reports HTTP status when its query fails
  ---
  duration_ms: 31.20975
  type: 'test'
  ...
# Subtest: staging status fails after reporting every component when the whole environment is stopped
ok 84 - staging status fails after reporting every component when the whole environment is stopped
  ---
  duration_ms: 27.791167
  type: 'test'
  ...
# Subtest: staging status preserves provenance failure and still reports every component
ok 85 - staging status preserves provenance failure and still reports every component
  ---
  duration_ms: 37.385792
  type: 'test'
  ...
# Subtest: staging status preserves lease failure and still reports every component
ok 86 - staging status preserves lease failure and still reports every component
  ---
  duration_ms: 33.372292
  type: 'test'
  ...
# Subtest: staging status retains isolated instance port overrides
ok 87 - staging status retains isolated instance port overrides
  ---
  duration_ms: 29.545666
  type: 'test'
  ...
# Subtest: staging status aggregates managed gateway ready state without deployment
ok 88 - staging status aggregates managed gateway ready state without deployment
  ---
  duration_ms: 37.935916
  type: 'test'
  ...
# Subtest: staging status aggregates managed gateway unavailable state without deployment
ok 89 - staging status aggregates managed gateway unavailable state without deployment
  ---
  duration_ms: 30.624
  type: 'test'
  ...
# Subtest: Pi-only status preserves its existing uninitialized semantics without running normal staging checks
ok 90 - Pi-only status preserves its existing uninitialized semantics without running normal staging checks
  ---
  duration_ms: 25.548125
  type: 'test'
  ...
# Subtest: health-check preserves Pi-only dispatch and delegated failures
ok 91 - health-check preserves Pi-only dispatch and delegated failures
  ---
  duration_ms: 24.893625
  type: 'test'
  ...
# Subtest: health-check compatibility entry runs the same read-only isolated status checks
ok 92 - health-check compatibility entry runs the same read-only isolated status checks
  ---
  duration_ms: 30.812
  type: 'test'
  ...
# Subtest: health-check forwards only status and preserves the staging hook exit code
ok 93 - health-check forwards only status and preserves the staging hook exit code
  ---
  duration_ms: 13.8105
  type: 'test'
  ...
# Subtest: health compatibility entries delegate checks instead of retaining independent environment or API logic
ok 94 - health compatibility entries delegate checks instead of retaining independent environment or API logic
  ---
  duration_ms: 0.972708
  type: 'test'
  ...
# Subtest: Windows health compatibility quotes its project path and preserves the delegated exit code before popd
ok 95 - Windows health compatibility quotes its project path and preserves the delegated exit code before popd
  ---
  duration_ms: 0.757208
  type: 'test'
  ...
1..95
# tests 95
# suites 0
# pass 95
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 37902.419041
TAP version 13
# Subtest: Unrun/unreviewed cases stay in denominator and prevent pass
ok 1 - Unrun/unreviewed cases stay in denominator and prevent pass
  ---
  duration_ms: 0.481875
  type: 'test'
  ...
# Subtest: Changed evidence or invented citations cannot receive a score
ok 2 - Changed evidence or invented citations cannot receive a score
  ---
  duration_ms: 0.163209
  type: 'test'
  ...
# Subtest: An incorrect answer fails despite otherwise perfect scores
ok 3 - An incorrect answer fails despite otherwise perfect scores
  ---
  duration_ms: 0.110125
  type: 'test'
  ...
# Subtest: Reviewed accuracy and planned denominator are distinct
ok 4 - Reviewed accuracy and planned denominator are distinct
  ---
  duration_ms: 0.133375
  type: 'test'
  ...
# Subtest: Duplicate result cannot inflate accuracy
ok 5 - Duplicate result cannot inflate accuracy
  ---
  duration_ms: 0.060375
  type: 'test'
  ...
# Subtest: Teaching failure cannot be reported as an overall pass
ok 6 - Teaching failure cannot be reported as an overall pass
  ---
  duration_ms: 0.112375
  type: 'test'
  ...
# Subtest: Coach challenge is independently scored with a coach-only denominator
ok 7 - Coach challenge is independently scored with a coach-only denominator
  ---
  duration_ms: 0.357666
  type: 'test'
  ...
# Subtest: Coach challenge review must cite that reply, and missing review stays pending
ok 8 - Coach challenge review must cite that reply, and missing review stays pending
  ---
  duration_ms: 0.146708
  type: 'test'
  ...
# Subtest: live local E2E rejects a stale, dirty, or unlabeled staging build
ok 9 - live local E2E rejects a stale, dirty, or unlabeled staging build
  ---
  duration_ms: 0.565959
  type: 'test'
  ...
# Subtest: local staging ports only accept the declared numeric overrides
ok 10 - local staging ports only accept the declared numeric overrides
  ---
  duration_ms: 1.453625
  type: 'test'
  ...
# Subtest: local target and account API endpoint use one paired managed staging configuration
ok 11 - local target and account API endpoint use one paired managed staging configuration
  ---
  duration_ms: 6.397291
  type: 'test'
  ...
# Subtest: only a managed local staging path and matching isolated database are accepted
ok 12 - only a managed local staging path and matching isolated database are accepted
  ---
  duration_ms: 0.80875
  type: 'test'
  ...
# Subtest: production rejects non-official and insecure targets before any browser call
ok 13 - production rejects non-official and insecure targets before any browser call
  ---
  duration_ms: 1.306916
  type: 'test'
  ...
# Subtest: local tests stay on isolated staging frontend and smoke plan is bounded
ok 14 - local tests stay on isolated staging frontend and smoke plan is bounded
  ---
  duration_ms: 0.813042
  type: 'test'
  ...
# Subtest: production health accepts the public API envelope and rejects a disconnected database
ok 15 - production health accepts the public API envelope and rejects a disconnected database
  ---
  duration_ms: 0.108042
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 15
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 56.504
TAP version 13
# Subtest: browser has an 18-minute whole-suite watchdog without changing other suites or explicit deadlines
ok 1 - browser has an 18-minute whole-suite watchdog without changing other suites or explicit deadlines
  ---
  duration_ms: 2.084542
  type: 'test'
  ...
# Subtest: whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
ok 2 - whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
  ---
  duration_ms: 792.1225
  type: 'test'
  ...
# Subtest: browser core gate includes vocabulary and lesson animation learner journeys
ok 3 - browser core gate includes vocabulary and lesson animation learner journeys
  ---
  duration_ms: 0.246959
  type: 'test'
  ...
# Subtest: a child that exits without TAP cannot report success
ok 4 - a child that exits without TAP cannot report success
  ---
  duration_ms: 39.165292
  type: 'test'
  ...
# Subtest: strict core gate: passing behavior
ok 5 - strict core gate: passing behavior
  ---
  duration_ms: 67.80775
  type: 'test'
  ...
# Subtest: strict core gate: broken behavior
ok 6 - strict core gate: broken behavior
  ---
  duration_ms: 66.853792
  type: 'test'
  ...
# Subtest: strict core gate: skipped environment
ok 7 - strict core gate: skipped environment
  ---
  duration_ms: 61.834208
  type: 'test'
  ...
# Subtest: strict core gate: empty suite
ok 8 - strict core gate: empty suite
  ---
  duration_ms: 54.1805
  type: 'test'
  ...
# Subtest: strict core gate: syntax error
ok 9 - strict core gate: syntax error
  ---
  duration_ms: 57.848083
  type: 'test'
  ...
# Subtest: strict core gate: exit without TAP
ok 10 - strict core gate: exit without TAP
  ---
  duration_ms: 63.783791
  type: 'test'
  ...
# Subtest: strict core gate: todo
ok 11 - strict core gate: todo
  ---
  duration_ms: 62.374041
  type: 'test'
  ...
# Subtest: 模块浏览器沿用当前环境登记清单，登记用例失败仍阻断
ok 12 - 模块浏览器沿用当前环境登记清单，登记用例失败仍阻断
  ---
  duration_ms: 161.006583
  type: 'test'
  ...
# Subtest: staging identifies the built code and only the snapshot actually recorded after restore
ok 13 - staging identifies the built code and only the snapshot actually recorded after restore
  ---
  duration_ms: 311.574042
  type: 'test'
  ...
# Subtest: staging distinguishes frontend startup source from the backend build and records the checkout tree
ok 14 - staging distinguishes frontend startup source from the backend build and records the checkout tree
  ---
  duration_ms: 290.742792
  type: 'test'
  ...
# Subtest: staging manages gateway launch, loopback health and stop without copying credentials
ok 15 - staging manages gateway launch, loopback health and stop without copying credentials
  ---
  duration_ms: 16.074083
  type: 'test'
  ...
# Subtest: canonical staging configures student citation files in the same private root as immutable textbook sources
ok 16 - canonical staging configures student citation files in the same private root as immutable textbook sources
  ---
  duration_ms: 97.428542
  type: 'test'
  ...
# Subtest: destructive sync failures invalidate the previous restored source and block start, release and inherit
ok 17 - destructive sync failures invalidate the previous restored source and block start, release and inherit
  ---
  duration_ms: 626.63525
  type: 'test'
  ...
# Subtest: provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path
ok 18 - provenance CLI invalidates snapshot even when the staging entry uses a symlink checkout path
  ---
  duration_ms: 124.286541
  type: 'test'
  ...
1..18
# tests 18
# suites 0
# pass 18
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1505.798708
TAP version 13
# Subtest: missing or unreadable restored-source metadata cannot allow ordinary start or inherited start
ok 1 - missing or unreadable restored-source metadata cannot allow ordinary start or inherited start
  ---
  duration_ms: 17.981459
  type: 'test'
  ...
# Subtest: another task and another overlapping worktree cannot take or stop a live lease
ok 2 - another task and another overlapping worktree cannot take or stop a live lease
  ---
  duration_ms: 6.293459
  type: 'test'
  ...
# Subtest: unknown active environment is read-only until explicit metadata-only claim
ok 3 - unknown active environment is read-only until explicit metadata-only claim
  ---
  duration_ms: 3.627416
  type: 'test'
  ...
# Subtest: same Issue can be reused serially and forged or concurrent operation tokens are refused
ok 4 - same Issue can be reused serially and forged or concurrent operation tokens are refused
  ---
  duration_ms: 4.931542
  type: 'test'
  ...
# Subtest: stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data
ok 5 - stop preserves ownership while PostgreSQL lives; explicit release requires stopped apps and recorded data
  ---
  duration_ms: 9.296416
  type: 'test'
  ...
# Subtest: stopped resources can be released without reserving unused ports forever
ok 6 - stopped resources can be released without reserving unused ports forever
  ---
  duration_ms: 5.051792
  type: 'test'
  ...
# Subtest: empty environment without historical source can still stop and explicitly release its unused reservation
ok 7 - empty environment without historical source can still stop and explicitly release its unused reservation
  ---
  duration_ms: 8.628167
  type: 'test'
  ...
# Subtest: released running database accepts an explicit sync; unexpected app occupation blocks takeover
ok 8 - released running database accepts an explicit sync; unexpected app occupation blocks takeover
  ---
  duration_ms: 3.27025
  type: 'test'
  ...
# Subtest: explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone
ok 9 - explicit same-owner frontend migration inherits data and leaves a reused old frontend port alone
  ---
  duration_ms: 5.167708
  type: 'test'
  ...
# Subtest: frontend migration rejects implicit inheritance, other owners and changes to other resources
ok 10 - frontend migration rejects implicit inheritance, other owners and changes to other resources
  ---
  duration_ms: 7.136
  type: 'test'
  ...
# Subtest: frontend migration rejects occupied new resources and changed snapshot identity
ok 11 - frontend migration rejects occupied new resources and changed snapshot identity
  ---
  duration_ms: 4.354792
  type: 'test'
  ...
# Subtest: explicitly released environment can change only gateway mode before inherit or sync without stopping PG
ok 12 - explicitly released environment can change only gateway mode before inherit or sync without stopping PG
  ---
  duration_ms: 6.882625
  type: 'test'
  ...
# Subtest: gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity
ok 13 - gateway mode transfer rejects implicit start, business port changes, other checkout and absent data identity
  ---
  duration_ms: 5.371708
  type: 'test'
  ...
# Subtest: gateway mode transfer probes old and new gateway resources and rejects either occupied set
ok 14 - gateway mode transfer probes old and new gateway resources and rejects either occupied set
  ---
  duration_ms: 7.343291
  type: 'test'
  ...
# Subtest: owner and instance resource definitions reject empty identity and ambiguous ports
ok 15 - owner and instance resource definitions reject empty identity and ambiguous ports
  ---
  duration_ms: 1.750541
  type: 'test'
  ...
# Subtest: independent instances using the same managed gateway port cannot overlap
ok 16 - independent instances using the same managed gateway port cannot overlap
  ---
  duration_ms: 4.092333
  type: 'test'
  ...
# Subtest: explicit shared gateway mode holds only its independent app resources
ok 17 - explicit shared gateway mode holds only its independent app resources
  ---
  duration_ms: 3.361542
  type: 'test'
  ...
# Subtest: shared gateway shell checks health without starting, claiming or stopping its forwarding
ok 18 - shared gateway shell checks health without starting, claiming or stopping its forwarding
  ---
  duration_ms: 45.166
  type: 'test'
  ...
# Subtest: shell reserves the managed gateway port and blocks unreadable config before mutations
ok 19 - shell reserves the managed gateway port and blocks unreadable config before mutations
  ---
  duration_ms: 120.145125
  type: 'test'
  ...
# Subtest: CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data
ok 20 - CLI wrapper authenticates its child, blocks other owners and releases then explicitly inherits preserved data
  ---
  duration_ms: 2940.125542
  type: 'test'
  ...
# Subtest: CLI frontend migration retains child authentication and does not touch the old port occupant
ok 21 - CLI frontend migration retains child authentication and does not touch the old port occupant
  ---
  duration_ms: 1649.511458
  type: 'test'
  ...
# Subtest: CLI status claim only writes ownership metadata and leaves external services untouched
ok 22 - CLI status claim only writes ownership metadata and leaves external services untouched
  ---
  duration_ms: 1547.97525
  type: 'test'
  ...
# Subtest: status from another checkout probes the registered environment labels and shows its actual source
ok 23 - status from another checkout probes the registered environment labels and shows its actual source
  ---
  duration_ms: 973.301584
  type: 'test'
  ...
# Subtest: probe failures do not classify inaccessible services as absent
ok 24 - probe failures do not classify inaccessible services as absent
  ---
  duration_ms: 411.633417
  type: 'test'
  ...
# Subtest: expired or unreadable records never allow takeover; isolated resource sets can coexist
ok 25 - expired or unreadable records never allow takeover; isolated resource sets can coexist
  ---
  duration_ms: 4.448417
  type: 'test'
  ...
# Subtest: shell hook blocks unowned active services before postgres or stop is invoked
ok 26 - shell hook blocks unowned active services before postgres or stop is invoked
  ---
  duration_ms: 10.420458
  type: 'test'
  ...
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761583456
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761583894
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761584474
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761584474/receipt.json
# 复用同一输入的独立审查通过凭据：<TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761584474/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761587032
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761587032/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761588026
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761588026/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761588754
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761589199
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761589199/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / available-model / medium；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761591681
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761591681/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761592902
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761592902/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761594219
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761594219/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761595587
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761595587/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761597085
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761597085/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761598731
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761598731/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761600362
# 复用同一输入的独立审查通过凭据：<TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761600362/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761602661
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761602661/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761604035
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761604035/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761605101
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761605101/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761606253
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761606253/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761607332
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761607332/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761608316
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761608316/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761609319
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761609319/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761610729
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761610729/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761611758
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761611758/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761612810
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761612810/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761613924
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761613924/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761615324
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761615324/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761616367
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761616367/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761617216
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761617216/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761618765
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761618765/receipt.json
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761619831
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761620386
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761620857
# 自动启动独立 Standards / Spec 审查：70ce58bd69939c3c349d5e110319bf0ef5d9e96b；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761621458
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/70ce58bd69939c3c349d5e110319bf0ef5d9e96b-1792761621458/receipt.json
# 自动启动独立 Standards / Spec 审查：7136345713203b6ef9187fd4222fb9358455a84e；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/7136345713203b6ef9187fd4222fb9358455a84e-1792761622717
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/7136345713203b6ef9187fd4222fb9358455a84e-1792761622717/receipt.json
# 自动启动独立 Standards / Spec 审查：23da538501b2dd873d81d4a8a4ea4196a46a66ae；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/23da538501b2dd873d81d4a8a4ea4196a46a66ae-1792761624072
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/23da538501b2dd873d81d4a8a4ea4196a46a66ae-1792761624072/receipt.json
# 自动启动独立 Standards / Spec 审查：404de158d5430f08180c4cd8bd82f0c80f2934b8；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/404de158d5430f08180c4cd8bd82f0c80f2934b8-1792761625459
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/404de158d5430f08180c4cd8bd82f0c80f2934b8-1792761625459/receipt.json
# 自动启动独立 Standards / Spec 审查：40b3a3675bbd0e785ed86c578644320be9170446；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/40b3a3675bbd0e785ed86c578644320be9170446-1792761626716
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/40b3a3675bbd0e785ed86c578644320be9170446-1792761626716/receipt.json
# 自动启动独立 Standards / Spec 审查：088f3bdae8b70c6e9101c267c3ce75bc12493c1c；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/088f3bdae8b70c6e9101c267c3ce75bc12493c1c-1792761627751
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/088f3bdae8b70c6e9101c267c3ce75bc12493c1c-1792761627751/receipt.json
# 自动启动独立 Standards / Spec 审查：f527d86e5565e7a1bd6ea39f961cfa6305c80933；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/f527d86e5565e7a1bd6ea39f961cfa6305c80933-1792761628736
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/f527d86e5565e7a1bd6ea39f961cfa6305c80933-1792761628736/receipt.json
# 自动启动独立 Standards / Spec 审查：bbdb7fa515f1256fcff6b7cc87a4a4f69a17b105；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/bbdb7fa515f1256fcff6b7cc87a4a4f69a17b105-1792761629456
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/bbdb7fa515f1256fcff6b7cc87a4a4f69a17b105-1792761629456/receipt.json
# 自动启动独立 Standards / Spec 审查：abb46b65ba2d306facd93f8961c4566e1898de08；<TEMP_ROOT>/review-runtime-WckeZm/bin/codex / codex-cli fixture-1 / gpt-6.1-sol / high；报告 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/abb46b65ba2d306facd93f8961c4566e1898de08-1792761639814
# 独立审查通过；凭据 <TEMP_ROOT>/review-runtime-WckeZm/.runtime/pr-agent-review/abb46b65ba2d306facd93f8961c4566e1898de08-1792761639814/receipt.json
# Subtest: fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt
ok 27 - fresh CLI reviewers are automatic, failure blocks, and changed Issue invalidates receipt
  ---
  duration_ms: 59333.613917
  type: 'test'
  ...
# Subtest: timeout kills a reviewer that ignores SIGTERM and waits for it to exit
ok 28 - timeout kills a reviewer that ignores SIGTERM and waits for it to exit
  ---
  duration_ms: 2005.926875
  type: 'test'
  ...
# Subtest: freezes selected protection IDs across Specs and requires an explicit reason for an empty selection
ok 29 - freezes selected protection IDs across Specs and requires an explicit reason for an empty selection
  ---
  duration_ms: 2.969708
  type: 'test'
  ...
# Subtest: covers every behavior unit, including unrelated B in the same file or same hunk as authorized A
ok 30 - covers every behavior unit, including unrelated B in the same file or same hunk as authorized A
  ---
  duration_ms: 0.986083
  type: 'test'
  ...
# Subtest: legitimate supporting code, tests and docs remain possible without expanding the selected AC
ok 31 - legitimate supporting code, tests and docs remain possible without expanding the selected AC
  ---
  duration_ms: 0.307583
  type: 'test'
  ...
# Subtest: missing, duplicated or unverified protected behavior blocks an otherwise passing repaired A
ok 32 - missing, duplicated or unverified protected behavior blocks an otherwise passing repaired A
  ---
  duration_ms: 1.086083
  type: 'test'
  ...
# Subtest: schema and direct runtime validation reject malformed fields rather than trusting CLI success
ok 33 - schema and direct runtime validation reject malformed fields rather than trusting CLI success
  ---
  duration_ms: 1.072208
  type: 'test'
  ...
# Subtest: fixed Git units include Chinese names, deletion, mode-only, binary and empty file changes; context is local and read-only
ok 34 - fixed Git units include Chinese names, deletion, mode-only, binary and empty file changes; context is local and read-only
  ---
  duration_ms: 838.537375
  type: 'test'
  ...
# Subtest: review selection is explicit and validates input without guessing model availability
ok 35 - review selection is explicit and validates input without guessing model availability
  ---
  duration_ms: 1.771334
  type: 'test'
  ...
# Subtest: explicit CLI binary is an absolute path and is never silently replaced
ok 36 - explicit CLI binary is an absolute path and is never silently replaced
  ---
  duration_ms: 0.178667
  type: 'test'
  ...
# Subtest: review source requires linked Issue, tracked Spec and explicit AC scope
ok 37 - review source requires linked Issue, tracked Spec and explicit AC scope
  ---
  duration_ms: 0.648042
  type: 'test'
  ...
# Subtest: zero process exit or overall pass does not override blockers, missing evidence or stale identity
ok 38 - zero process exit or overall pass does not override blockers, missing evidence or stale identity
  ---
  duration_ms: 1.963625
  type: 'test'
  ...
# Subtest: native hook denies direct PR commands but permits read-only commands and formal entry
ok 39 - native hook denies direct PR commands but permits read-only commands and formal entry
  ---
  duration_ms: 620.845042
  type: 'test'
  ...
# Subtest: installation preserves other hooks and does not create native trust
ok 40 - installation preserves other hooks and does not create native trust
  ---
  duration_ms: 63.491583
  type: 'test'
  ...
# Subtest: in-progress attempts and unpublished submissions never become failed or lost students
ok 41 - in-progress attempts and unpublished submissions never become failed or lost students
  ---
  duration_ms: 3.620208
  type: 'test'
  ...
# Subtest: module visitors, actions and AI calls retain separate units and do not form an invented funnel
ok 42 - module visitors, actions and AI calls retain separate units and do not form an invented funnel
  ---
  duration_ms: 0.577958
  type: 'test'
  ...
# Subtest: identity and content fields from aggregate exports are never copied into a report
ok 43 - identity and content fields from aggregate exports are never copied into a report
  ---
  duration_ms: 0.275584
  type: 'test'
  ...
# Subtest: empty cohorts stay unavailable rather than yielding zero percent or top exits
ok 44 - empty cohorts stay unavailable rather than yielding zero percent or top exits
  ---
  duration_ms: 0.168542
  type: 'test'
  ...
# Subtest: missing source or incompatible cohorts reject an apparently valid success report
ok 45 - missing source or incompatible cohorts reject an apparently valid success report
  ---
  duration_ms: 2.679958
  type: 'test'
  ...
# Subtest: collection gaps and unknown deployed version remain visible
ok 46 - collection gaps and unknown deployed version remain visible
  ---
  duration_ms: 0.300167
  type: 'test'
  ...
# Subtest: the command accepts a real dashboard envelope and writes only sanitized reports
ok 47 - the command accepts a real dashboard envelope and writes only sanitized reports
  ---
  duration_ms: 80.41475
  type: 'test'
  ...
# Subtest: offline COPY keeps attempt cohort through later submissions, exclusions and PII private
ok 48 - offline COPY keeps attempt cohort through later submissions, exclusions and PII private
  ---
  duration_ms: 0.98125
  type: 'test'
  ...
# Subtest: snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data
ok 49 - snapshot decoder refuses incomplete schema and mismatched trusted hash without raw data
  ---
  duration_ms: 1.12375
  type: 'test'
  ...
# Subtest: snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials
ok 50 - snapshot CLI verifies bytes and invokes stdout-only pg_restore without database credentials
  ---
  duration_ms: 435.405125
  type: 'test'
  ...
# Subtest: prepare exports four immutable cases with independent facts and no fabricated review
ok 51 - prepare exports four immutable cases with independent facts and no fabricated review
  ---
  duration_ms: 1.755625
  type: 'test'
  ...
# 已准备4个固定用例：<TEMP_ROOT>/teaching-cli-LBJmXo/prepared/teaching-packet.json；真实模型与教师审核未运行。
# 教学回放：pending；教师校准：pending；<TEMP_ROOT>/teaching-cli-LBJmXo/scored/teaching-report.json
# 教学回放：failed；教师校准：pending；<TEMP_ROOT>/teaching-cli-LBJmXo/failed/teaching-report.json
# Subtest: CLI keeps unrun/controlled evidence pending and blocks a critical failure
ok 52 - CLI keeps unrun/controlled evidence pending and blocks a critical failure
  ---
  duration_ms: 18.666875
  type: 'test'
  ...
# Subtest: correct final grading cannot hide an incorrect explanation of a valid step
ok 53 - correct final grading cannot hide an incorrect explanation of a valid step
  ---
  duration_ms: 0.643292
  type: 'test'
  ...
# Subtest: missing reply or unassessed criteria remains pending, never teaching success
ok 54 - missing reply or unassessed criteria remains pending, never teaching success
  ---
  duration_ms: 0.725
  type: 'test'
  ...
# Subtest: mismatched suite, duplicated cases and invented review criteria are rejected
ok 55 - mismatched suite, duplicated cases and invented review criteria are rejected
  ---
  duration_ms: 0.744583
  type: 'test'
  ...
# Subtest: only complete real model evidence with a version can pass the replay batch
ok 56 - only complete real model evidence with a version can pass the replay batch
  ---
  duration_ms: 1.074708
  type: 'test'
  ...
# Subtest: a reply to another problem cannot count as the fixed replay case
ok 57 - a reply to another problem cannot count as the fixed replay case
  ---
  duration_ms: 0.446
  type: 'test'
  ...
# Subtest: fixed replay calls the provided seam in order and preserves a failed case without leaking errors
ok 58 - fixed replay calls the provided seam in order and preserves a failed case without leaking errors
  ---
  duration_ms: 2.258125
  type: 'test'
  ...
1..58
# tests 58
# suites 0
# pass 58
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 61394.444834
TAP version 13
# Subtest: 提交三个结构化 JSON，保留目标、归档来源与服务端回执
ok 1 - 提交三个结构化 JSON，保留目标、归档来源与服务端回执
  ---
  duration_ms: 17.25975
  type: 'test'
  ...
# Subtest: 题卡指向不同原书时，本地校验失败且不会请求服务器
ok 2 - 题卡指向不同原书时，本地校验失败且不会请求服务器
  ---
  duration_ms: 1.840167
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 旧版本 即使自身 PASS 也不能放行
ok 3 - 同 documentId 的 rawSources 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.958834
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 错误原件哈希 即使自身 PASS 也不能放行
ok 4 - 同 documentId 的 rawSources 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.226291
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 缺版本证据 即使自身 PASS 也不能放行
ok 5 - 同 documentId 的 rawSources 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.054042
  type: 'test'
  ...
# Subtest: 同 documentId 的 rawSources 缺原件哈希证据 即使自身 PASS 也不能放行
ok 6 - 同 documentId 的 rawSources 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.0355
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 旧版本 即使自身 PASS 也不能放行
ok 7 - 同 documentId 的 sources 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.035542
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 错误原件哈希 即使自身 PASS 也不能放行
ok 8 - 同 documentId 的 sources 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.029
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 缺版本证据 即使自身 PASS 也不能放行
ok 9 - 同 documentId 的 sources 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.0265
  type: 'test'
  ...
# Subtest: 同 documentId 的 sources 缺原件哈希证据 即使自身 PASS 也不能放行
ok 10 - 同 documentId 的 sources 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.02675
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 旧版本 即使自身 PASS 也不能放行
ok 11 - 同 documentId 的 sourceAccess 旧版本 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.192209
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 错误原件哈希 即使自身 PASS 也不能放行
ok 12 - 同 documentId 的 sourceAccess 错误原件哈希 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.215416
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 缺版本证据 即使自身 PASS 也不能放行
ok 13 - 同 documentId 的 sourceAccess 缺版本证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.06375
  type: 'test'
  ...
# Subtest: 同 documentId 的 sourceAccess 缺原件哈希证据 即使自身 PASS 也不能放行
ok 14 - 同 documentId 的 sourceAccess 缺原件哈希证据 即使自身 PASS 也不能放行
  ---
  duration_ms: 0.025792
  type: 'test'
  ...
# Subtest: 引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致
ok 15 - 引用新 PDF 但实际打开旧 PDF，不能以可访问代替内容一致
  ---
  duration_ms: 0.04325
  type: 'test'
  ...
# Subtest: 每条引用都需要对应访问证据，不能只检查其中一个链接
ok 16 - 每条引用都需要对应访问证据，不能只检查其中一个链接
  ---
  duration_ms: 0.028125
  type: 'test'
  ...
# Subtest: 计划模式列出完整部署与验收阶段，不访问文件或网络
ok 17 - 计划模式列出完整部署与验收阶段，不访问文件或网络
  ---
  duration_ms: 0.37575
  type: 'test'
  ...
# Subtest: CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取
ok 18 - CLI 默认仅输出计划，模拟配置的服务器文件不存在也不会尝试读取
  ---
  duration_ms: 36.89875
  type: 'test'
  ...
# Subtest: 缺场景、错原书或用例引用其他文档时拒绝 Benchmark
ok 19 - 缺场景、错原书或用例引用其他文档时拒绝 Benchmark
  ---
  duration_ms: 1.0245
  type: 'test'
  ...
# Subtest: 即使用例自身报告 PASS，混入其他教材来源也不能放行
ok 20 - 即使用例自身报告 PASS，混入其他教材来源也不能放行
  ---
  duration_ms: 0.230083
  type: 'test'
  ...
# Subtest: 仅完整的模拟场景与同一本书来源全部通过时判定 PASS
ok 21 - 仅完整的模拟场景与同一本书来源全部通过时判定 PASS
  ---
  duration_ms: 0.122042
  type: 'test'
  ...
# Subtest: 服务器原件哈希不一致时停止在文件阶段，不访问生产 API
ok 22 - 服务器原件哈希不一致时停止在文件阶段，不访问生产 API
  ---
  duration_ms: 3.448125
  type: 'test'
  ...
# Subtest: quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐
ok 23 - quality runner 保留原始检索和引用实际版本/哈希，不用预期值补齐
  ---
  duration_ms: 0.808334
  type: 'test'
  ...
# Subtest: source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐
ok 24 - source access 记录实际访问 hash/ref，旧版本链接或缺版本响应不能被引用补齐
  ---
  duration_ms: 13.630333
  type: 'test'
  ...
# Subtest: 输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED
ok 25 - 输入 SHA 与 run URL 不能冒充已运行版本；完整 API 模拟通过仍明确 NOT_VERIFIED
  ---
  duration_ms: 7.309875
  type: 'test'
  ...
# Subtest: 教师 PDF 实际哈希不符 即使正文 detail 正确也失败关闭
ok 26 - 教师 PDF 实际哈希不符 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 2.268958
  type: 'test'
  ...
# Subtest: 教师 PDF 实际版本不符 即使正文 detail 正确也失败关闭
ok 27 - 教师 PDF 实际版本不符 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 1.205458
  type: 'test'
  ...
# Subtest: 教师 PDF 实际版本缺失 即使正文 detail 正确也失败关闭
ok 28 - 教师 PDF 实际版本缺失 即使正文 detail 正确也失败关闭
  ---
  duration_ms: 0.863416
  type: 'test'
  ...
# Subtest: real PostgreSQL: failed promotion rolls back, same generation resumes, revision preserves old version and teacher edits
ok 29 - real PostgreSQL: failed promotion rolls back, same generation resumes, revision preserves old version and teacher edits
  ---
  duration_ms: 5522.416625
  type: 'test'
  ...
# Subtest: package contract rejects missing pages, foreign relations, approval and escaped assets
ok 30 - package contract rejects missing pages, foreign relations, approval and escaped assets
  ---
  duration_ms: 2.227208
  type: 'test'
  ...
# Subtest: schema length constraints block before artifact writing
ok 31 - schema length constraints block before artifact writing
  ---
  duration_ms: 1.8085
  type: 'test'
  ...
# Subtest: bbox tolerance does not normalize text, other numbers or page identity
ok 32 - bbox tolerance does not normalize text, other numbers or page identity
  ---
  duration_ms: 0.447625
  type: 'test'
  ...
# Subtest: local source checksum and realpath checks reject modified files
ok 33 - local source checksum and realpath checks reject modified files
  ---
  duration_ms: 7.518
  type: 'test'
  ...
# Subtest: file transfer publishes only verified files and resumes after interruption
ok 34 - file transfer publishes only verified files and resumes after interruption
  ---
  duration_ms: 12.097292
  type: 'test'
  ...
# Subtest: transfer hash mismatch and symlink paths never publish bad input
ok 35 - transfer hash mismatch and symlink paths never publish bad input
  ---
  duration_ms: 1.26225
  type: 'test'
  ...
# Subtest: request framing handles arbitrary boundaries and rejects trailing bytes
ok 36 - request framing handles arbitrary boundaries and rejects trailing bytes
  ---
  duration_ms: 0.356459
  type: 'test'
  ...
# Subtest: ready replay goes straight to verify with zero transfers or writes
ok 37 - ready replay goes straight to verify with zero transfers or writes
  ---
  duration_ms: 0.699625
  type: 'test'
  ...
# Subtest: retry transfers only missing assets and fences runtime and target snapshot
ok 38 - retry transfers only missing assets and fences runtime and target snapshot
  ---
  duration_ms: 1.103291
  type: 'test'
  ...
# Subtest: concurrent/busy and failed transfer stop without a database write
ok 39 - concurrent/busy and failed transfer stop without a database write
  ---
  duration_ms: 1.121542
  type: 'test'
  ...
# Subtest: diagnostics redact arbitrary ORM errors and credentials
ok 40 - diagnostics redact arbitrary ORM errors and credentials
  ---
  duration_ms: 0.501542
  type: 'test'
  ...
# Subtest: wrong DB and incompatible runtime are rejected before file inspection
ok 41 - wrong DB and incompatible runtime are rejected before file inspection
  ---
  duration_ms: 1.095416
  type: 'test'
  ...
# Subtest: existing manual edits in an unsealed candidate cannot be overwritten
ok 42 - existing manual edits in an unsealed candidate cannot be overwritten
  ---
  duration_ms: 1.067291
  type: 'test'
  ...
# Subtest: promotion failure rolls back pages; retry resumes same version and ready replay is read-only
ok 43 - promotion failure rolls back pages; retry resumes same version and ready replay is read-only
  ---
  duration_ms: 5.145583
  type: 'test'
  ...
# Subtest: changed teacher text, source or active target prevents successful readback/write
ok 44 - changed teacher text, source or active target prevents successful readback/write
  ---
  duration_ms: 3.222583
  type: 'test'
  ...
# Subtest: readback detects altered private body even if its stored content hash was not updated
ok 45 - readback detects altered private body even if its stored content hash was not updated
  ---
  duration_ms: 3.051417
  type: 'test'
  ...
# Subtest: version-level course binding is protected even when course default KB is unset
ok 46 - version-level course binding is protected even when course default KB is unset
  ---
  duration_ms: 0.41
  type: 'test'
  ...
# Subtest: preflight contract rejects duplicate/empty section keys, illegal order and oversized book title
ok 47 - preflight contract rejects duplicate/empty section keys, illegal order and oversized book title
  ---
  duration_ms: 0.834875
  type: 'test'
  ...
# Subtest: readback rejects source, display and relationship drift with unchanged body hashes
ok 48 - readback rejects source, display and relationship drift with unchanged body hashes
  ---
  duration_ms: 7.056
  type: 'test'
  ...
# Subtest: default course binding and stale expected ready pointer block before promotion
ok 49 - default course binding and stale expected ready pointer block before promotion
  ---
  duration_ms: 4.372708
  type: 'test'
  ...
# Subtest: metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes
ok 50 - metadata owners reject orphan figure/entity refs, foreign source pages and oversized unit before writes
  ---
  duration_ms: 0.977416
  type: 'test'
  ...
1..50
# tests 50
# suites 0
# pass 50
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5572.511042
TAP version 13
# Subtest: Pi upgrade restores old service after cleanup failure
ok 1 - Pi upgrade restores old service after cleanup failure
  ---
  duration_ms: 842.145458
  type: 'test'
  ...
# Subtest: Pi upgrade restores old service after backup failure
ok 2 - Pi upgrade restores old service after backup failure
  ---
  duration_ms: 351.009542
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1225.685917
TAP version 13
# Subtest: OCR release none: capability before URL switch and reversible candidate
ok 1 - OCR release none: capability before URL switch and reversible candidate
  ---
  duration_ms: 626.519292
  type: 'test'
  ...
# Subtest: OCR release build: capability before URL switch and reversible candidate
ok 2 - OCR release build: capability before URL switch and reversible candidate
  ---
  duration_ms: 200.246375
  type: 'test'
  ...
# Subtest: OCR release start: capability before URL switch and reversible candidate
ok 3 - OCR release start: capability before URL switch and reversible candidate
  ---
  duration_ms: 310.806125
  type: 'test'
  ...
# Subtest: OCR release probe: capability before URL switch and reversible candidate
ok 4 - OCR release probe: capability before URL switch and reversible candidate
  ---
  duration_ms: 369.959708
  type: 'test'
  ...
# Subtest: OCR release foreign: capability before URL switch and reversible candidate
ok 5 - OCR release foreign: capability before URL switch and reversible candidate
  ---
  duration_ms: 276.057583
  type: 'test'
  ...
# Subtest: the domestic entrypoint runs OCR before backend startup and includes compensation
ok 6 - the domestic entrypoint runs OCR before backend startup and includes compensation
  ---
  duration_ms: 0.894959
  type: 'test'
  ...
1..6
# tests 6
# suites 0
# pass 6
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1820.753166
TAP version 13
# Subtest: backup and preflight precede maintenance; stop precedes SQL and recording
ok 1 - backup and preflight precede maintenance; stop precedes SQL and recording
  ---
  duration_ms: 0.671209
  type: 'test'
  ...
# Subtest: failure at verifyBackup does not continue or restart old code
ok 2 - failure at verifyBackup does not continue or restart old code
  ---
  duration_ms: 0.198167
  type: 'test'
  ...
# Subtest: failure at preflight does not continue or restart old code
ok 3 - failure at preflight does not continue or restart old code
  ---
  duration_ms: 0.041041
  type: 'test'
  ...
# Subtest: failure at stop does not continue or restart old code
ok 4 - failure at stop does not continue or restart old code
  ---
  duration_ms: 0.038792
  type: 'test'
  ...
# Subtest: failure at apply does not continue or restart old code
ok 5 - failure at apply does not continue or restart old code
  ---
  duration_ms: 0.039625
  type: 'test'
  ...
# Subtest: failure at resolve does not continue or restart old code
ok 6 - failure at resolve does not continue or restart old code
  ---
  duration_ms: 0.032334
  type: 'test'
  ...
# Subtest: completed release does not repeat namespace exchange
ok 7 - completed release does not repeat namespace exchange
  ---
  duration_ms: 0.04125
  type: 'test'
  ...
# Subtest: only the known frozen legacy projection failure is reset before continuing
ok 8 - only the known frozen legacy projection failure is reset before continuing
  ---
  duration_ms: 0.160125
  type: 'test'
  ...
# Subtest: an unrelated failed migration remains blocked
ok 9 - an unrelated failed migration remains blocked
  ---
  duration_ms: 0.217667
  type: 'test'
  ...
# Subtest: committed SQL without migration receipt fails closed rather than exchanging again
ok 10 - committed SQL without migration receipt fails closed rather than exchanging again
  ---
  duration_ms: 0.234666
  type: 'test'
  ...
# Subtest: actual release rollback keeps maintenance and never restores/restarts the old application
ok 11 - actual release rollback keeps maintenance and never restores/restarts the old application
  ---
  duration_ms: 5.994209
  type: 'test'
  ...
1..11
# tests 11
# suites 0
# pass 11
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 50.028958
TAP version 13
# Subtest: a frontend-only release archive reproduces the missing public type dependency
ok 1 - a frontend-only release archive reproduces the missing public type dependency
  ---
  duration_ms: 589.271958
  type: 'test'
  ...
# Subtest: the actual frontend release archive resolves external imports without backend runtime or private inputs
ok 2 - the actual frontend release archive resolves external imports without backend runtime or private inputs
  ---
  duration_ms: 449.909958
  type: 'test'
  ...
# Subtest: gateway npm test runs with only the files actually copied into its Docker image
ok 3 - gateway npm test runs with only the files actually copied into its Docker image
  ---
  duration_ms: 2051.362375
  type: 'test'
  ...
# Subtest: chat backend parsing normalizes quotes, whitespace, and case
ok 4 - chat backend parsing normalizes quotes, whitespace, and case
  ---
  duration_ms: 23.582333
  type: 'test'
  ...
# Subtest: chat backend defaults to direct and rejects unsupported values
ok 5 - chat backend defaults to direct and rejects unsupported values
  ---
  duration_ms: 44.490166
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2086.708208
TAP version 13
# Subtest: speech diagnostics distinguish known WAV and download failures
ok 1 - speech diagnostics distinguish known WAV and download failures
  ---
  duration_ms: 0.392083
  type: 'test'
  ...
# Subtest: speech diagnostics never echo arbitrary provider messages or codes
ok 2 - speech diagnostics never echo arbitrary provider messages or codes
  ---
  duration_ms: 0.059959
  type: 'test'
  ...
# Subtest: speech diagnostics run when the immutable release is invoked through current symlink
ok 3 - speech diagnostics run when the immutable release is invoked through current symlink
  ---
  duration_ms: 30.265292
  type: 'test'
  ...
# Subtest: WAV structural diagnostics only emit bounded integer metadata
ok 4 - WAV structural diagnostics only emit bounded integer metadata
  ---
  duration_ms: 0.184042
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 66.959208
TAP version 13
# Subtest: explicit all/off and ordinary keep; credentials stay at the gateway
ok 1 - explicit all/off and ordinary keep; credentials stay at the gateway
  ---
  duration_ms: 156.466333
  type: 'test'
  ...
# Subtest: ordinary domestic releases close optional voice configuration stdin
ok 2 - ordinary domestic releases close optional voice configuration stdin
  ---
  duration_ms: 0.165084
  type: 'test'
  ...
# Subtest: one DashScope key provisions the domestic gateway and binds only its access secret to the business service
ok 3 - one DashScope key provisions the domestic gateway and binds only its access secret to the business service
  ---
  duration_ms: 70.748875
  type: 'test'
  ...
# Subtest: domestic gateway provisioning fails closed without the one required provider key
ok 4 - domestic gateway provisioning fails closed without the one required provider key
  ---
  duration_ms: 25.136041
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 199.094458
AI 网关发布失败，回滚到: <TEMP_ROOT>/tmp.8OtH7rRPS8/releases/old-release
AI 网关发布失败，回滚到: <TEMP_ROOT>/tmp.8OtH7rRPS8/releases/old-release
AI 网关回滚后的可用性探针失败，服务需要人工介入
旧网关发布缺少可核对的回滚清单: <TEMP_ROOT>/tmp.8OtH7rRPS8/releases/legacy-release/runtime.env；请先从该旧版本及实际配置恢复清单
AI 网关启动健康检查失败
ai-gateway release rollback contract passed
TAP version 13
# Subtest: CI 只在本地执行，不恢复已删除的云端测试工作流
ok 1 - CI 只在本地执行，不恢复已删除的云端测试工作流
  ---
  duration_ms: 0.790583
  type: 'test'
  ...
# Subtest: 生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明
ok 2 - 生产发布必须要求目标 SHA 具有可信签名的本地 CI 证明
  ---
  duration_ms: 0.875541
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 549.664416

````
