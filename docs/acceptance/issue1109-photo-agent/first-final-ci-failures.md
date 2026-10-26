# 第一轮提交门禁失败记录

提交 ab277e7a；保留真实失败及修复边界，不把该轮写为通过。

## 报告隔离库完整 TAP 阶段

````text
TAP version 13
# Subtest: report vertical slice: 32 messages → StudentService → recovered worker → DOCX → guardian HTTP, revision and revocation
not ok 1 - report vertical slice: 32 messages → StudentService → recovered worker → DOCX → guardian HTTP, revision and revocation
  ---
  duration_ms: 36.780959
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/learning-report-e2e.postgres.spec.ts:39:22'
  failureType: 'testCodeFailure'
  error: |-
    
    Invalid `db.aiModel.create()` invocation in
    /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/learning-report-e2e.postgres.spec.ts:49:36
    
      46   await db.userRole.createMany({ data: (roleName === 'student' ? [student] : users).map(user => ({ userId: user.id, roleId: role.id })) })
      47 }
      48 await db.parentChild.create({ data: { parentId: parent.id, childId: student.id } })
    → 49 const model = await db.aiModel.create(
    The column `ai_models.photo_agent_capability` does not exist in the current database.
  code: 'ERR_TEST_FAILURE'
  stack: |-
    $n.handleRequestError (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:7315)
    $n.handleAndLogRequestError (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:6623)
    $n.request (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:6307)
    async l (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:130:9633)
    async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/learning-report-e2e.postgres.spec.ts:49:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: isolated PostgreSQL: published report day boundaries and keyset pages are invariant across database time zones
    # Subtest: UTC: Beijing day boundaries
    ok 1 - UTC: Beijing day boundaries
      ---
      duration_ms: 3.59725
      type: 'test'
      ...
    # Subtest: UTC: equal-time pagination
    ok 2 - UTC: equal-time pagination
      ---
      duration_ms: 1.734292
      type: 'test'
      ...
    # Subtest: Asia/Shanghai: Beijing day boundaries
    ok 3 - Asia/Shanghai: Beijing day boundaries
      ---
      duration_ms: 1.589667
      type: 'test'
      ...
    # Subtest: Asia/Shanghai: equal-time pagination
    ok 4 - Asia/Shanghai: equal-time pagination
      ---
      duration_ms: 1.026459
      type: 'test'
      ...
    # Subtest: Asia/Kathmandu: Beijing day boundaries
    ok 5 - Asia/Kathmandu: Beijing day boundaries
      ---
      duration_ms: 2.890542
      type: 'test'
      ...
    # Subtest: Asia/Kathmandu: equal-time pagination
    ok 6 - Asia/Kathmandu: equal-time pagination
      ---
      duration_ms: 1.142333
      type: 'test'
      ...
    1..6
ok 2 - isolated PostgreSQL: published report day boundaries and keyset pages are invariant across database time zones
  ---
  duration_ms: 58.93075
  type: 'test'
  ...
# Subtest: published report dates include only the Shanghai day boundaries in UTC and Shanghai DB sessions
ok 3 - published report dates include only the Shanghai day boundaries in UTC and Shanghai DB sessions
  ---
  duration_ms: 27.265208
  type: 'test'
  ...
# Subtest: published report cursor returns all same-timestamp reports once in UTC and Shanghai DB sessions
ok 4 - published report cursor returns all same-timestamp reports once in UTC and Shanghai DB sessions
  ---
  duration_ms: 39.93825
  type: 'test'
  ...
# Subtest: isolated PostgreSQL: idempotency, leases, fencing, CAS and retained versions
ok 5 - isolated PostgreSQL: idempotency, leases, fencing, CAS and retained versions
  ---
  duration_ms: 87.455083
  type: 'test'
  ...
# Subtest: frozen sources: late pending completion, retry, missing/changed rows and render-time mutation fail closed
not ok 6 - frozen sources: late pending completion, retry, missing/changed rows and render-time mutation fail closed
  ---
  duration_ms: 25.285083
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/learning-report-store.postgres.spec.ts:256:22'
  failureType: 'testCodeFailure'
  error: |-
    
    Invalid `db.aiModel.create()` invocation in
    /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/learning-report-store.postgres.spec.ts:247:36
    
      244 const db = new PrismaClient({ datasources: { db: { url } } }), directory = await mkdtemp(join(tmpdir(), 'frozen-report-'))
      245 try {
      246   const learner = await db.user.create({ data: { username: `frozen-${randomUUID()}`, password: 'test', name: '学生' } })
    → 247   const model = await db.aiModel.create(
    The column `ai_models.photo_agent_capability` does not exist in the current database.
  code: 'ERR_TEST_FAILURE'
  stack: |-
    $n.handleRequestError (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:7315)
    $n.handleAndLogRequestError (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:6623)
    $n.request (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:6307)
    async l (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:130:9633)
    async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/learning-report-store.postgres.spec.ts:247:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: unbound: denial before reading content or file
ok 7 - unbound: denial before reading content or file
  ---
  duration_ms: 1.222375
  type: 'test'
  ...
# Subtest: revoked: denial before reading content or file
ok 8 - revoked: denial before reading content or file
  ---
  duration_ms: 0.151042
  type: 'test'
  ...
# Subtest: cross-student: denial before reading content or file
ok 9 - cross-student: denial before reading content or file
  ---
  duration_ms: 0.331959
  type: 'test'
  ...
# Subtest: old file URL: denial before reading content or file
ok 10 - old file URL: denial before reading content or file
  ---
  duration_ms: 0.2095
  type: 'test'
  ...
# Subtest: shared_self authorizes the narrow report capability
ok 11 - shared_self authorizes the narrow report capability
  ---
  duration_ms: 0.114583
  type: 'test'
  ...
# Subtest: guardian_binding authorizes the narrow report capability
ok 12 - guardian_binding authorizes the narrow report capability
  ---
  duration_ms: 0.059958
  type: 'test'
  ...
# Subtest: isolated PostgreSQL + real HTTP: published dates, bound/self, version/read monotonicity, private files and revocation
ok 13 - isolated PostgreSQL + real HTTP: published dates, bound/self, version/read monotonicity, private files and revocation
  ---
  duration_ms: 212.451875
  type: 'test'
  ...
# Subtest: candidate survives export failure and rejects stale or different content
ok 14 - candidate survives export failure and rejects stale or different content
  ---
  duration_ms: 67.720958
  type: 'test'
  ...
# Subtest: structured intent: 生成 Word 学习报告
ok 15 - structured intent: 生成 Word 学习报告
  ---
  duration_ms: 1.606292
  type: 'test'
  ...
# Subtest: structured intent: 修改刚才报告的数学部分
ok 16 - structured intent: 修改刚才报告的数学部分
  ---
  duration_ms: 0.3885
  type: 'test'
  ...
# Subtest: structured intent: Word 报告是什么意思
ok 17 - structured intent: Word 报告是什么意思
  ---
  duration_ms: 0.135041
  type: 'test'
  ...
# Subtest: structured intent: 修改刚才报告
ok 18 - structured intent: 修改刚才报告
  ---
  duration_ms: 0.118667
  type: 'test'
  ...
# Subtest: invalid model decisions cannot choose actor or arbitrary file paths
ok 19 - invalid model decisions cannot choose actor or arbitrary file paths
  ---
  duration_ms: 0.36
  type: 'test'
  ...
# Subtest: Shanghai calendar days become inclusive UTC instants
ok 20 - Shanghai calendar days become inclusive UTC instants
  ---
  duration_ms: 0.267667
  type: 'test'
  ...
# Subtest: generation binds actor/session/cutoff and a stable request key to the stored message
ok 21 - generation binds actor/session/cutoff and a stable request key to the stored message
  ---
  duration_ms: 0.712625
  type: 'test'
  ...
# Subtest: other students cannot route a tool
ok 22 - other students cannot route a tool
  ---
  duration_ms: 0.149417
  type: 'test'
  ...
# Subtest: revision must match an owned current version and preserve original scope
ok 23 - revision must match an owned current version and preserve original scope
  ---
  duration_ms: 0.413375
  type: 'test'
  ...
# Subtest: isolated PostgreSQL: formal turn replay, worker recovery, real DOCX, failure retry, ownership
not ok 24 - isolated PostgreSQL: formal turn replay, worker recovery, real DOCX, failure retry, ownership
  ---
  duration_ms: 43.665792
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/student-report-tool.spec.ts:75:22'
  failureType: 'testCodeFailure'
  error: |-
    
    Invalid `db.aiModel.create()` invocation in
    /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/student-report-tool.spec.ts:92:36
    
      89 }
      90 const blobs = new PrivateLearningAssetBlobStore(assetDirectory)
      91 const owner = new LearningAssetOwner(new PrismaLearningAssetStore(db), blobs, {} as any)
    → 92 const model = await db.aiModel.create(
    The column `ai_models.photo_agent_capability` does not exist in the current database.
  code: 'ERR_TEST_FAILURE'
  stack: |-
    $n.handleRequestError (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:7315)
    $n.handleAndLogRequestError (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:6623)
    $n.request (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:121:6307)
    async l (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/node_modules/@prisma/client/runtime/library.js:130:9633)
    async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/student-report-tool.spec.ts:92:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: download edge rejects missing identity before accessing storage and sanitizes internal failures
ok 25 - download edge rejects missing identity before accessing storage and sanitizes internal failures
  ---
  duration_ms: 0.6925
  type: 'test'
  ...
# Subtest: intent never calls an old session model with isActive=0
ok 26 - intent never calls an old session model with isActive=0
  ---
  duration_ms: 0.372375
  type: 'test'
  ...
# Subtest: worker never calls an old session model with isActive=0
ok 27 - worker never calls an old session model with isActive=0
  ---
  duration_ms: 0.495375
  type: 'test'
  ...
# Subtest: intent never calls an old session model with allowStudentSelect=0
ok 28 - intent never calls an old session model with allowStudentSelect=0
  ---
  duration_ms: 0.162625
  type: 'test'
  ...
# Subtest: worker never calls an old session model with allowStudentSelect=0
ok 29 - worker never calls an old session model with allowStudentSelect=0
  ---
  duration_ms: 0.103292
  type: 'test'
  ...
# Subtest: intent never calls an old session model with connectionStatus=0
ok 30 - intent never calls an old session model with connectionStatus=0
  ---
  duration_ms: 0.09875
  type: 'test'
  ...
# Subtest: worker never calls an old session model with connectionStatus=0
ok 31 - worker never calls an old session model with connectionStatus=0
  ---
  duration_ms: 0.136291
  type: 'test'
  ...
# Subtest: no eligible student model means no intent completion call
ok 32 - no eligible student model means no intent completion call
  ---
  duration_ms: 0.074625
  type: 'test'
  ...
1..32
# tests 38
# suites 0
# pass 35
# fail 3
# cancelled 0
# skipped 0
# todo 0
# duration_ms 12529.073709

````

## domestic frontend release is a fixed static-only target

完整单例 TAP 失败段；原日志 `.runtime/local-ci/20261026-194438-25845/frontend.log` SHA256 `4122ea02455c74305e22090fe58f5e090a2b604be784d71569a545f51bf57316`。

````text
# Subtest: domestic frontend release is a fixed static-only target
not ok 305 - domestic frontend release is a fixed static-only target
  ---
  duration_ms: 1.447959
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/frontend-only-release.spec.mjs:7:1'
  failureType: 'testCodeFailure'
  error: |-
    The input did not match the regular expression /^git -C "\$PROJECT_DIR" archive "\$DEPLOY_SHA" frontend backend\/src\/learning-core\/learning-report\/public\/v1\/learning-report\.interface\.ts backend\/src\/learning-core\/public\/v1\/coach-agent-ui\.ts > "\$archive_file"$/m. Input:
    
    '#!/usr/bin/env bash\n' +
      '\n' +
      'set -Eeuo pipefail\n' +
      '\n' +
      'DEPLOY_SHA="${1:?deploy SHA is required}"\n' +
      'PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"\n' +
      '# shellcheck disable=SC1091\n' +
      'source "$PROJECT_DIR/deploy/targets/domestic-production.env"\n' +
      '# shellcheck disable=SC1091\n' +
      'source "$PROJECT_DIR/deploy/scripts/release-retention.sh"\n' +
      'export RELEASE_RETENTION_COUNT="${RELEASE_RETENTION_COUNT:-3}"\n' +
      'export BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"\n' +
      'export RELEASE_MIN_FREE_GB="${RELEASE_MIN_FREE_GB:-20}"\n' +
      '\n' +
      'if [[ "$PROJECT_DIR" != /data/xiangyang-source ]]; then\n' +
      '  echo "国内服务器源码目录必须是 /data/xiangyang-source" >&2\n' +
      '  exit 1\n' +
      'fi\n' +
      '\n' +
      'timestamp="$(date -u +%Y%m%dT%H%M%SZ)"\n' +
      'release_dir="$RELEASE_PATH/$DEPLOY_SHA/frontend-$timestamp"\n' +
      'backup_dir="$BACKUP_PATH/${timestamp}-frontend-pre-$DEPLOY_SHA"\n' +
      'frontend_dir="$DEPLOY_PATH/frontend"\n' +
      'public_frontend_dir="${PUBLIC_FRONTEND_DIR:-$frontend_dir}"\n' +
      'switched=0\n' +
      'completed=0\n' +
      'had_frontend_dist=0\n' +
      'had_public_frontend_dist=0\n' +
      '\n' +
      'backup_path() {\n' +
      '  local source="$1"\n' +
      '  local backup="$2"\n' +
      '  [[ -e "$source" ]] || return 0\n' +
      '  cp -a "$source" "$backup"\n' +
      '}\n' +
      '\n' +
      'restore_path() {\n' +
      '  local backup="$1"\n' +
      '  local target="$2"\n' +
      '  [[ -e "$backup" ]] || return 0\n' +
      '  rm -rf "$target"\n' +
      '  cp -a "$backup" "$target"\n' +
      '}\n' +
      '\n' +
      "# Vite's entry script can remain in a student's HTTP cache during a release.\n" +
      '# Keep its immutable hashed chunks while replacing index.html and the new build.\n' +
      'stage_frontend_dist() {\n' +
      '  local current="$1"\n' +
      '  local next="$2"\n' +
      '  rm -rf "$next"\n' +
      '  if [[ -d "$current" ]]; then\n' +
      '    cp -a "$current" "$next"\n' +
      '  else\n' +
      '    mkdir -p "$next"\n' +
      '  fi\n' +
      '  cp -a "$release_dir/frontend/dist/." "$next/"\n' +
      '}\n' +
      '\n' +
      'rollback() {\n' +
      '  local exit_code=$?\n' +
      '  trap - EXIT\n' +
      '  if (( exit_code != 0 && switched == 1 && completed == 0 )); then\n' +
      '    echo "前端发布失败，恢复静态文件: $backup_dir" >&2\n' +
      '    if (( had_frontend_dist == 1 )); then\n' +
      '      restore_path "$backup_dir/frontend-dist" "$frontend_dir/dist"\n' +
      '    else\n' +
      '      rm -rf "$frontend_dir/dist"\n' +
      '    fi\n' +
      '    if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then\n' +
      '      if (( had_public_frontend_dist == 1 )); then\n' +
      '        restore_path "$backup_dir/public-frontend-dist" "$public_frontend_dir/dist"\n' +
      '      else\n' +
      '        rm -rf "$public_frontend_dir/dist"\n' +
      '      fi\n' +
      '    fi\n' +
      '  fi\n' +
      '  exit "$exit_code"\n' +
      '}\n' +
      'trap rollback EXIT\n' +
      "trap 'exit 1' HUP INT QUIT TERM\n" +
      '\n' +
      'release_retention_prepare_storage "$RELEASE_PATH" "$BACKUP_PATH" "$DEPLOY_PATH"\n' +
      'mkdir -p "$release_dir" "$backup_dir" "$frontend_dir" "$public_frontend_dir"\n' +
      'chmod 700 "$backup_dir"\n' +
      '# Frontend imports these portable public contracts using repository paths.\n' +
      '# Include the contracts from the same commit, not backend runtime files.\n' +
      'archive_file="$release_dir/.frontend-source.tar"\n' +
      'git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" frontend backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts backend/src/learning-core/public/v1/coach-agent-ui.ts backend/src/student/photo-study/photo-agent-contract.ts > "$archive_file"\n' +
      'tar -xf "$archive_file" -C "$release_dir"\n' +
      'rm -f "$archive_file"\n' +
      '\n' +
      'if [[ -n "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then\n' +
      '  VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" \\\n' +
      '    node "$PROJECT_DIR/scripts/release-artifact.mjs" extract "$XIANGYANG_RELEASE_ARTIFACT_FILE" "$DEPLOY_SHA" domestic-frontend "$release_dir"\n' +
      'else\n' +
      '  (\n' +
      '    cd "$release_dir"\n' +
      '    VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" \\\n' +
      '      node "$PROJECT_DIR/scripts/local-ci-build.mjs" frontend "$PROJECT_DIR/.runtime/release-build-cache" --install\n' +
      '  )\n' +
      'fi\n' +
      'test -f "$release_dir/frontend/dist/index.html"\n' +
      '\n' +
      'if [[ -e "$frontend_dir/dist" ]]; then\n' +
      '  had_frontend_dist=1\n' +
      'fi\n' +
      'backup_path "$frontend_dir/dist" "$backup_dir/frontend-dist"\n' +
      'if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then\n' +
      '  if [[ -e "$public_frontend_dir/dist" ]]; then\n' +
      '    had_public_frontend_dist=1\n' +
      '  fi\n' +
      '  backup_path "$public_frontend_dir/dist" "$backup_dir/public-frontend-dist"\n' +
      'fi\n' +
      '\n' +
      'stage_frontend_dist "$frontend_dir/dist" "$frontend_dir/dist.next"\n' +
      'if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then\n' +
      '  stage_frontend_dist "$public_frontend_dir/dist" "$public_frontend_dir/dist.next"\n' +
      'fi\n' +
      '\n' +
      'switched=1\n' +
      'rm -rf "$frontend_dir/dist"\n' +
      'mv "$frontend_dir/dist.next" "$frontend_dir/dist"\n' +
      'if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then\n' +
      '  rm -rf "$public_frontend_dir/dist"\n' +
      '  mv "$public_frontend_dir/dist.next" "$public_frontend_dir/dist"\n' +
      'fi\n' +
      '\n' +
      'static_base_url="${FRONTEND_ACCEPTANCE_BASE_URL:-https://$HEALTH_HOST}"\n' +
      'if [[ ! "$static_base_url" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then\n' +
      '  echo "前端验收地址必须是不带路径的 HTTPS 基础地址" >&2\n' +
      '  exit 1\n' +
      'fi\n' +
      `asset_path="$(sed -n 's#.*src="\\(/assets/[^"]*\\.js\\)".*#\\1#p' "$release_dir/frontend/dist/index.html" | head -n 1)"\n` +
      'if [[ -z "$asset_path" ]]; then\n' +
      '  echo "前端构建产物缺少入口脚本" >&2\n' +
      '  exit 1\n' +
      'fi\n' +
      'curl --fail --silent --show-error --retry 3 "$static_base_url/" | grep -F "$asset_path" >/dev/null\n' +
      'curl --fail --silent --show-error --retry 3 "$static_base_url$asset_path" >/dev/null\n' +
      '\n' +
      'completed=1\n' +
      'trap - EXIT\n' +
      'if ! release_retention_prune "$RELEASE_PATH" "$BACKUP_PATH"; then\n' +
      '  echo "发布已成功，但历史发布目录清理失败；请在下次发布前检查磁盘。" >&2\n' +
      'fi\n' +
      'echo "✅ 国内前端静态资源发布成功: $DEPLOY_SHA"\n' +
      'echo "前端静态文件恢复点: $backup_dir"\n'
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  actual: |-
    #!/usr/bin/env bash
    
    set -Eeuo pipefail
    
    DEPLOY_SHA="${1:?deploy SHA is required}"
    PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
    # shellcheck disable=SC1091
    source "$PROJECT_DIR/deploy/targets/domestic-production.env"
    # shellcheck disable=SC1091
    source "$PROJECT_DIR/deploy/scripts/release-retention.sh"
    export RELEASE_RETENTION_COUNT="${RELEASE_RETENTION_COUNT:-3}"
    export BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
    export RELEASE_MIN_FREE_GB="${RELEASE_MIN_FREE_GB:-20}"
    
    if [[ "$PROJECT_DIR" != /data/xiangyang-source ]]; then
      echo "国内服务器源码目录必须是 /data/xiangyang-source" >&2
      exit 1
    fi
    
    timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
    release_dir="$RELEASE_PATH/$DEPLOY_SHA/frontend-$timestamp"
    backup_dir="$BACKUP_PATH/${timestamp}-frontend-pre-$DEPLOY_SHA"
    frontend_dir="$DEPLOY_PATH/frontend"
    public_frontend_dir="${PUBLIC_FRONTEND_DIR:-$frontend_dir}"
    switched=0
    completed=0
    had_frontend_dist=0
    had_public_frontend_dist=0
    
    backup_path() {
      local source="$1"
      local backup="$2"
      [[ -e "$source" ]] || return 0
      cp -a "$source" "$backup"
    }
    
    restore_path() {
      local backup="$1"
      local target="$2"
      [[ -e "$backup" ]] || return 0
      rm -rf "$target"
      cp -a "$backup" "$target"
    }
    
    # Vite's entry script can remain in a student's HTTP cache during a release.
    # Keep its immutable hashed chunks while replacing index.html and the new build.
    stage_frontend_dist() {
      local current="$1"
      local next="$2"
      rm -rf "$next"
      if [[ -d "$current" ]]; then
        cp -a "$current" "$next"
      else
        mkdir -p "$next"
      fi
      cp -a "$release_dir/frontend/dist/." "$next/"
    }
    
    rollback() {
      local exit_code=$?
      trap - EXIT
      if (( exit_code != 0 && switched == 1 && completed == 0 )); then
        echo "前端发布失败，恢复静态文件: $backup_dir" >&2
        if (( had_frontend_dist == 1 )); then
          restore_path "$backup_dir/frontend-dist" "$frontend_dir/dist"
        else
          rm -rf "$frontend_dir/dist"
        fi
        if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
          if (( had_public_frontend_dist == 1 )); then
            restore_path "$backup_dir/public-frontend-dist" "$public_frontend_dir/dist"
          else
            rm -rf "$public_frontend_dir/dist"
          fi
        fi
      fi
      exit "$exit_code"
    }
    trap rollback EXIT
    trap 'exit 1' HUP INT QUIT TERM
    
    release_retention_prepare_storage "$RELEASE_PATH" "$BACKUP_PATH" "$DEPLOY_PATH"
    mkdir -p "$release_dir" "$backup_dir" "$frontend_dir" "$public_frontend_dir"
    chmod 700 "$backup_dir"
    # Frontend imports these portable public contracts using repository paths.
    # Include the contracts from the same commit, not backend runtime files.
    archive_file="$release_dir/.frontend-source.tar"
    git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" frontend backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts backend/src/learning-core/public/v1/coach-agent-ui.ts backend/src/student/photo-study/photo-agent-contract.ts > "$archive_file"
    tar -xf "$archive_file" -C "$release_dir"
    rm -f "$archive_file"
    
    if [[ -n "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then
      VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" \
        node "$PROJECT_DIR/scripts/release-artifact.mjs" extract "$XIANGYANG_RELEASE_ARTIFACT_FILE" "$DEPLOY_SHA" domestic-frontend "$release_dir"
    else
      (
        cd "$release_dir"
        VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" \
          node "$PROJECT_DIR/scripts/local-ci-build.mjs" frontend "$PROJECT_DIR/.runtime/release-build-cache" --install
      )
    fi
    test -f "$release_dir/frontend/dist/index.html"
    
    if [[ -e "$frontend_dir/dist" ]]; then
      had_frontend_dist=1
    fi
    backup_path "$frontend_dir/dist" "$backup_dir/frontend-dist"
    if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
      if [[ -e "$public_frontend_dir/dist" ]]; then
        had_public_frontend_dist=1
      fi
      backup_path "$public_frontend_dir/dist" "$backup_dir/public-frontend-dist"
    fi
    
    stage_frontend_dist "$frontend_dir/dist" "$frontend_dir/dist.next"
    if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
      stage_frontend_dist "$public_frontend_dir/dist" "$public_frontend_dir/dist.next"
    fi
    
    switched=1
    rm -rf "$frontend_dir/dist"
    mv "$frontend_dir/dist.next" "$frontend_dir/dist"
    if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
      rm -rf "$public_frontend_dir/dist"
      mv "$public_frontend_dir/dist.next" "$public_frontend_dir/dist"
    fi
    
    static_base_url="${FRONTEND_ACCEPTANCE_BASE_URL:-https://$HEALTH_HOST}"
    if [[ ! "$static_base_url" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then
      echo "前端验收地址必须是不带路径的 HTTPS 基础地址" >&2
      exit 1
    fi
    asset_path="$(sed -n 's#.*src="\(/assets/[^"]*\.js\)".*#\1#p' "$release_dir/frontend/dist/index.html" | head -n 1)"
    if [[ -z "$asset_path" ]]; then
      echo "前端构建产物缺少入口脚本" >&2
      exit 1
    fi
    curl --fail --silent --show-error --retry 3 "$static_base_url/" | grep -F "$asset_path" >/dev/null
    curl --fail --silent --show-error --retry 3 "$static_base_url$asset_path" >/dev/null
    
    completed=1
    trap - EXIT
    if ! release_retention_prune "$RELEASE_PATH" "$BACKUP_PATH"; then
      echo "发布已成功，但历史发布目录清理失败；请在下次发布前检查磁盘。" >&2
    fi
    echo "✅ 国内前端静态资源发布成功: $DEPLOY_SHA"
    echo "前端静态文件恢复点: $backup_dir"
    
  operator: 'match'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/frontend-only-release.spec.mjs:34:10)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.start (node:internal/test_runner/test:944:17)
    startSubtestAfterBootstrap (node:internal/test_runner/harness:296:17)
  ...

````

## refresh restores an in-flight whole-page run and cancel binds its existing request

完整单例 TAP 失败段；原日志 `.runtime/local-ci/20261026-194438-25845/browser.log` SHA256 `c271bbcc020e23c8ebd419c565434c0c0a0441467189fb2be3136eb5686b9b7b`。

````text
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request
not ok 122 - refresh restores an in-flight whole-page run and cancel binds its existing request
  ---
  duration_ms: 733.934667
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/photo-agent.browser.integration.spec.mjs:162:1'
  failureType: 'testCodeFailure'
  error: "Cannot read properties of undefined (reading 'body')"
  code: 'ERR_TEST_FAILURE'
  name: 'TypeError'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/photo-agent.browser.integration.spec.mjs:173:83)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

````
