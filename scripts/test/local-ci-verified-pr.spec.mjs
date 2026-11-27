import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const sha = 'a'.repeat(40)
const nonUiBody = '关联 #1083\nTargeted release\n'
const uiFile = 'frontend/src/assets/styles/student-sage.scss'
const backendSource = 'backend/src/student/student.service.ts'
const noVisibleBody = '关联 #1283\n\n## UI 验收\n- 类型：无可见变化\n- 版本：' + sha + '\n- 原因：仅提取私有辅助函数，页面及操作结果相同。\n'
const evidenceBase = 'https://github.com/fixture/repo/blob/' + 'c'.repeat(40) + '/evidence/'
const comparisonUrl = evidenceBase + 'comparison.png?raw=true'
const h5Url = evidenceBase + 'README.md'
const videoUrl = 'https://github.com/user-attachments/assets/9f388ed1-7151-4113-9487-d40b17f36cc3'
const visualBody = `关联 #1283

## UI 验收

- 类型：视觉
- 版本：\`${sha}\`
- 环境：隔离 staging，Chrome 1440 px，合成数据
- 对照图：![创建中禁用态改前和改后](${comparisonUrl})
- H5：[浏览三个状态](${h5Url})
- 证据清单：${evidenceBase}ui-evidence.json
`
const recording = `- 录屏：[创建会话](${videoUrl})\n`
const interactionBody = visualBody.replace('类型：视觉', '类型：交互') + recording

function run(mode, { files = [], body = nonUiBody, remoteBody = body, ...overrides } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'verified-pr-'))
  try {
    mkdirSync(join(root, 'scripts')); mkdirSync(join(root, 'bin'))
    copyFileSync(new URL('../verified-pr.sh', import.meta.url), join(root, 'scripts/verified-pr.sh'))
    copyFileSync(new URL('../pr-ui-evidence.mjs', import.meta.url), join(root, 'scripts/pr-ui-evidence.mjs'))
    writeFileSync(join(root, 'body.md'), body)
    writeFileSync(join(root, 'remote-body.md'), remoteBody)
    writeFileSync(join(root, 'changed-files'), files.map(file => file + '\0').join(''))
    writeFileSync(join(root, 'bin/git'), `#!/bin/bash
echo "git $*" >> "$CALLS"
case "$*" in
  'rev-parse HEAD') echo '${sha}' ;;
  'branch --show-current') echo codex/fixture ;;
  'status --porcelain --untracked-files=normal') [[ "$FAIL_STEP" != dirty ]] || echo ' M dirty' ;;
  'config --path --get core.hooksPath') echo .githooks ;;
  'merge-base --is-ancestor origin/main '*) [[ "$FAIL_STEP" != stale ]] ;;
  'diff --name-only -z --no-renames origin/main...'*' --') [[ "$FAIL_STEP" != diff ]] && cat "$CHANGED_FILES" ;;
  '-c core.hooksPath='*' push '*) [[ "$FAIL_STEP" != push ]] ;;
  'fetch origin main') [[ "$FAIL_STEP" != fetch ]] ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    writeFileSync(join(root, 'bin/gh'), `#!/bin/bash
echo "gh $*" >> "$CALLS"
case "$*" in
  'repo view '*) echo fixture/repo ;;
  'api repos/fixture/repo/contents/evidence/ui-evidence.json?ref='*) [[ "$FAIL_STEP" != manifest ]] && echo "$UI_EVIDENCE" ;;
  'issue view '*) [[ "$FAIL_STEP" != issue ]] ;;
  'pr view '*'--json body'*) [[ "$FAIL_STEP" != body ]] && cat "$REMOTE_BODY" ;;
  'pr view '*) echo "$PR_META" ;;
  'pr create '*|'pr merge '*) [[ "$FAIL_STEP" != remote ]] ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    const calls = join(root, 'calls')
    const candidate = mode === 'merge' ? remoteBody : body
    const uiEvidence = { head: sha, comparison: comparisonUrl, h5: h5Url, recording: candidate.includes(recording) ? videoUrl : null }
    const result = spawnSync('bash', ['scripts/verified-pr.sh', ...(mode === 'create' ? ['create', 'Release', join(root, 'body.md')] : ['merge', '123'])], {
      cwd: root, encoding: 'utf8', env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, CALLS: calls, CHANGED_FILES: join(root, 'changed-files'), REMOTE_BODY: join(root, 'remote-body.md'), FAIL_STEP: '', UI_EVIDENCE: Buffer.from(JSON.stringify(uiEvidence)).toString('base64'), PR_META: JSON.stringify({headRefOid: sha, baseRefName:'main', state:'OPEN', isDraft:false, isCrossRepository:false}), ...overrides },
    })
    return { ...result, calls: readFileSync(calls, 'utf8') }
  } finally { rmSync(root, { recursive: true, force: true }) }
}
test('clean task branch creates PR without running or claiming CI', () => {
  const result = run('create')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, / push origin codex\/fixture/)
  assert.match(result.calls, /gh pr create /)
  assert.doesNotMatch(result.calls, /local-ci|publish|pr-agent-review/)
})
test('dirty branch, failed push or missing issue cannot create PR', () => {
  for (const step of ['dirty', 'fetch', 'issue', 'push']) {
    const result = run('create', { FAIL_STEP: step })
    assert.notEqual(result.status, 0, step)
    assert.doesNotMatch(result.calls, /gh pr create /)
  }
})
test('merge pins exact head and rejects stale or unrelated PRs', () => {
  const result = run('merge')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, new RegExp(`gh pr merge 123 --repo fixture/repo --merge --match-head-commit ${sha}`))
  assert.doesNotMatch(result.calls, /local-ci|publish|pr-agent-review/)
  for (const override of [{headRefOid:'b'.repeat(40)}, {baseRefName:'other'}, {state:'MERGED'}, {isDraft:true}, {isCrossRepository:true}]) {
    const bad = run('merge', { PR_META: JSON.stringify({headRefOid:sha,baseRefName:'main',state:'OPEN',isDraft:false,isCrossRepository:false,...override}) })
    assert.notEqual(bad.status, 0)
    assert.doesNotMatch(bad.calls, /gh pr merge /)
  }
  for (const step of ['dirty','stale','body']) {
    const bad = run('merge', { FAIL_STEP: step })
    assert.notEqual(bad.status, 0, step)
    assert.doesNotMatch(bad.calls, /gh pr merge /)
  }
})

test('creates visual and interaction PRs and accepts explicit no-visible-change reasoning', () => {
  for (const body of [visualBody, interactionBody, noVisibleBody]) {
    const result = run('create', { files: [uiFile], body })
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.calls, / push origin codex\/fixture/)
    assert.match(result.calls, /gh pr create /)
  }
  const unrelated = run('create', { files: ['frontend/test/ui.spec.mjs', 'frontend/src/components/README.md', 'docs/local-ci.md'] })
  assert.equal(unrelated.status, 0, unrelated.stderr)
})

test('incomplete or stale evidence blocks before push even when markup appears elsewhere', () => {
  const cases = [
    [nonUiBody, /UI 验收/],
    [visualBody.replace(/^.*对照图.*\n/m, '') + '\n## 备注\n![图](https://example.com/before.png)\n', /对照图/],
    [visualBody.replace(/^.*对照图.*\n/m, line => `~~~md\n${line}~~~\n`), /对照图/],
    [visualBody.replace(/^.*H5.*\n/m, line => `<!--\n${line}-->\n`), /H5/],
    [visualBody.replace(sha, 'b'.repeat(40)), /版本/],
    [visualBody.replace(/^.*环境.*\n/m, ''), /环境/],
    [visualBody.replace('类型：视觉', '类型：交互'), /录屏/],
    [interactionBody.replace(videoUrl, h5Url), /不同/],
    [visualBody.replace(/^.*证据清单.*\n/m, ''), /证据清单/],
    [visualBody.replace(h5Url, 'https://example.com/mutable-preview'), /固定提交/],
    [visualBody.replace(comparisonUrl, evidenceBase + 'other.png?raw=true'), /证据清单不符/],
    [noVisibleBody.replace(/^.*原因.*\n/m, ''), /原因/],
  ]
  for (const [body, message] of cases) {
    const result = run('create', { files: [uiFile], body })
    assert.notEqual(result.status, 0, body)
    assert.match(result.stderr, message)
    assert.doesNotMatch(result.calls, / push |gh pr create /)
  }
  const frontendBuildChange = run('create', { files: ['frontend/tsconfig.json'] })
  assert.notEqual(frontendBuildChange.status, 0)
  assert.match(frontendBuildChange.stderr, /UI 验收/)
  assert.doesNotMatch(frontendBuildChange.calls, / push |gh pr create /)
  const unreadableDiff = run('create', { FAIL_STEP: 'diff' })
  assert.notEqual(unreadableDiff.status, 0)
  assert.doesNotMatch(unreadableDiff.calls, / push |gh pr create /)
})

test('merge rechecks the current remote PR body and declared backend-induced interaction', () => {
  const result = run('merge', { files: [uiFile], body: nonUiBody, remoteBody: interactionBody })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, /gh pr merge /)
  for (const [files, remoteBody] of [
    [[uiFile], visualBody.replace(/^.*H5.*\n/m, '')],
    [[backendSource], interactionBody.replace(recording, '')],
  ]) {
    const bad = run('merge', { files, body: interactionBody, remoteBody })
    assert.notEqual(bad.status, 0)
    assert.doesNotMatch(bad.calls, /gh pr merge /)
  }
})

test('backend source also requires a declaration for the exact head before create or merge', () => {
  for (const mode of ['create', 'merge']) {
    for (const [body, error] of [[nonUiBody, /UI 验收/], [noVisibleBody.replace(sha, 'b'.repeat(40)), /版本/]]) {
      const bad = run(mode, { files: [backendSource], body })
      assert.notEqual(bad.status, 0, mode)
      assert.match(bad.stderr, error)
      assert.doesNotMatch(bad.calls, / push |gh pr create |gh pr merge /)
    }
    const accepted = run(mode, { files: [backendSource], body: noVisibleBody })
    assert.equal(accepted.status, 0, accepted.stderr)
    assert.match(accepted.calls, new RegExp('gh pr ' + mode + ' '))
  }
})


test('pre-push and pre-merge both reject evidence pinned to an earlier PR head', () => {
  const prior = { head: 'd'.repeat(40), comparison: comparisonUrl, h5: h5Url, recording: null }
  const UI_EVIDENCE = Buffer.from(JSON.stringify(prior)).toString('base64')
  for (const mode of ['create', 'merge']) {
    const result = run(mode, { body: visualBody, files: [uiFile], UI_EVIDENCE })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /证据清单属于其他提交/)
    assert.doesNotMatch(result.calls, / push |gh pr create |gh pr merge /)
  }
})
