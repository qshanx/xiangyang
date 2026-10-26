# 报告隔离库与新模型字段兼容

第一轮最终门禁 `20261026-194438-25845` 的三个报告 PostgreSQL 测试都在 AiModel.create 处失败：隔离库未执行本次 photo_page_agent 迁移，缺少 photo_agent_capability。保留旧基线与报告触发器测试，只在建库脚本中追加执行真实迁移。以下为最终修复版完整报告 PostgreSQL TAP 段；原始后端日志 SHA256 `604e8a264aa81343b7c02d6d17cfbd2a281a9af8acd898e05c8487cc617d6f3d`。测试文件与原业务实现未更改。

````text
TAP version 13
# Subtest: report vertical slice: 32 messages → StudentService → recovered worker → DOCX → guardian HTTP, revision and revocation
ok 1 - report vertical slice: 32 messages → StudentService → recovered worker → DOCX → guardian HTTP, revision and revocation
  ---
  duration_ms: 471.085125
  type: 'test'
  ...
# Subtest: isolated PostgreSQL: published report day boundaries and keyset pages are invariant across database time zones
    # Subtest: UTC: Beijing day boundaries
    ok 1 - UTC: Beijing day boundaries
      ---
      duration_ms: 3.718042
      type: 'test'
      ...
    # Subtest: UTC: equal-time pagination
    ok 2 - UTC: equal-time pagination
      ---
      duration_ms: 1.4855
      type: 'test'
      ...
    # Subtest: Asia/Shanghai: Beijing day boundaries
    ok 3 - Asia/Shanghai: Beijing day boundaries
      ---
      duration_ms: 1.511958
      type: 'test'
      ...
    # Subtest: Asia/Shanghai: equal-time pagination
    ok 4 - Asia/Shanghai: equal-time pagination
      ---
      duration_ms: 0.943542
      type: 'test'
      ...
    # Subtest: Asia/Kathmandu: Beijing day boundaries
    ok 5 - Asia/Kathmandu: Beijing day boundaries
      ---
      duration_ms: 1.57625
      type: 'test'
      ...
    # Subtest: Asia/Kathmandu: equal-time pagination
    ok 6 - Asia/Kathmandu: equal-time pagination
      ---
      duration_ms: 2.543959
      type: 'test'
      ...
    1..6
ok 2 - isolated PostgreSQL: published report day boundaries and keyset pages are invariant across database time zones
  ---
  duration_ms: 58.592584
  type: 'test'
  ...
# Subtest: published report dates include only the Shanghai day boundaries in UTC and Shanghai DB sessions
ok 3 - published report dates include only the Shanghai day boundaries in UTC and Shanghai DB sessions
  ---
  duration_ms: 28.066167
  type: 'test'
  ...
# Subtest: published report cursor returns all same-timestamp reports once in UTC and Shanghai DB sessions
ok 4 - published report cursor returns all same-timestamp reports once in UTC and Shanghai DB sessions
  ---
  duration_ms: 36.865916
  type: 'test'
  ...
# Subtest: isolated PostgreSQL: idempotency, leases, fencing, CAS and retained versions
ok 5 - isolated PostgreSQL: idempotency, leases, fencing, CAS and retained versions
  ---
  duration_ms: 86.152583
  type: 'test'
  ...
# Subtest: frozen sources: late pending completion, retry, missing/changed rows and render-time mutation fail closed
ok 6 - frozen sources: late pending completion, retry, missing/changed rows and render-time mutation fail closed
  ---
  duration_ms: 284.158416
  type: 'test'
  ...
# Subtest: unbound: denial before reading content or file
ok 7 - unbound: denial before reading content or file
  ---
  duration_ms: 1.200166
  type: 'test'
  ...
# Subtest: revoked: denial before reading content or file
ok 8 - revoked: denial before reading content or file
  ---
  duration_ms: 0.145333
  type: 'test'
  ...
# Subtest: cross-student: denial before reading content or file
ok 9 - cross-student: denial before reading content or file
  ---
  duration_ms: 0.295667
  type: 'test'
  ...
# Subtest: old file URL: denial before reading content or file
ok 10 - old file URL: denial before reading content or file
  ---
  duration_ms: 0.207917
  type: 'test'
  ...
# Subtest: shared_self authorizes the narrow report capability
ok 11 - shared_self authorizes the narrow report capability
  ---
  duration_ms: 0.112292
  type: 'test'
  ...
# Subtest: guardian_binding authorizes the narrow report capability
ok 12 - guardian_binding authorizes the narrow report capability
  ---
  duration_ms: 0.059791
  type: 'test'
  ...
# Subtest: isolated PostgreSQL + real HTTP: published dates, bound/self, version/read monotonicity, private files and revocation
ok 13 - isolated PostgreSQL + real HTTP: published dates, bound/self, version/read monotonicity, private files and revocation
  ---
  duration_ms: 179.359417
  type: 'test'
  ...
# Subtest: candidate survives export failure and rejects stale or different content
ok 14 - candidate survives export failure and rejects stale or different content
  ---
  duration_ms: 67.61275
  type: 'test'
  ...
# Subtest: structured intent: 生成 Word 学习报告
ok 15 - structured intent: 生成 Word 学习报告
  ---
  duration_ms: 1.540792
  type: 'test'
  ...
# Subtest: structured intent: 修改刚才报告的数学部分
ok 16 - structured intent: 修改刚才报告的数学部分
  ---
  duration_ms: 0.37575
  type: 'test'
  ...
# Subtest: structured intent: Word 报告是什么意思
ok 17 - structured intent: Word 报告是什么意思
  ---
  duration_ms: 0.131
  type: 'test'
  ...
# Subtest: structured intent: 修改刚才报告
ok 18 - structured intent: 修改刚才报告
  ---
  duration_ms: 0.112417
  type: 'test'
  ...
# Subtest: invalid model decisions cannot choose actor or arbitrary file paths
ok 19 - invalid model decisions cannot choose actor or arbitrary file paths
  ---
  duration_ms: 0.330667
  type: 'test'
  ...
# Subtest: Shanghai calendar days become inclusive UTC instants
ok 20 - Shanghai calendar days become inclusive UTC instants
  ---
  duration_ms: 0.1925
  type: 'test'
  ...
# Subtest: generation binds actor/session/cutoff and a stable request key to the stored message
ok 21 - generation binds actor/session/cutoff and a stable request key to the stored message
  ---
  duration_ms: 0.668
  type: 'test'
  ...
# Subtest: other students cannot route a tool
ok 22 - other students cannot route a tool
  ---
  duration_ms: 0.14825
  type: 'test'
  ...
# Subtest: revision must match an owned current version and preserve original scope
ok 23 - revision must match an owned current version and preserve original scope
  ---
  duration_ms: 0.447791
  type: 'test'
  ...
# Subtest: isolated PostgreSQL: formal turn replay, worker recovery, real DOCX, failure retry, ownership
ok 24 - isolated PostgreSQL: formal turn replay, worker recovery, real DOCX, failure retry, ownership
  ---
  duration_ms: 233.914958
  type: 'test'
  ...
# Subtest: download edge rejects missing identity before accessing storage and sanitizes internal failures
ok 25 - download edge rejects missing identity before accessing storage and sanitizes internal failures
  ---
  duration_ms: 0.214042
  type: 'test'
  ...
# Subtest: intent never calls an old session model with isActive=0
ok 26 - intent never calls an old session model with isActive=0
  ---
  duration_ms: 0.344167
  type: 'test'
  ...
# Subtest: worker never calls an old session model with isActive=0
ok 27 - worker never calls an old session model with isActive=0
  ---
  duration_ms: 0.161167
  type: 'test'
  ...
# Subtest: intent never calls an old session model with allowStudentSelect=0
ok 28 - intent never calls an old session model with allowStudentSelect=0
  ---
  duration_ms: 0.098125
  type: 'test'
  ...
# Subtest: worker never calls an old session model with allowStudentSelect=0
ok 29 - worker never calls an old session model with allowStudentSelect=0
  ---
  duration_ms: 0.060875
  type: 'test'
  ...
# Subtest: intent never calls an old session model with connectionStatus=0
ok 30 - intent never calls an old session model with connectionStatus=0
  ---
  duration_ms: 0.072917
  type: 'test'
  ...
# Subtest: worker never calls an old session model with connectionStatus=0
ok 31 - worker never calls an old session model with connectionStatus=0
  ---
  duration_ms: 0.15325
  type: 'test'
  ...
# Subtest: no eligible student model means no intent completion call
ok 32 - no eligible student model means no intent completion call
  ---
  duration_ms: 0.047583
  type: 'test'
  ...
1..32
# tests 38
# suites 0
# pass 38
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 12910.682166

````
