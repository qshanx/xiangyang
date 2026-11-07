import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const sha = 'a'.repeat(40)
function run(mode, overrides = {}) {
  const root = mkdtempSync(join(tmpdir(), 'verified-pr-'))
  try {
    mkdirSync(join(root, 'scripts')); mkdirSync(join(root, 'bin'))
    copyFileSync(new URL('../verified-pr.sh', import.meta.url), join(root, 'scripts/verified-pr.sh'))
    writeFileSync(join(root, 'body.md'), '关联 #1083\nTargeted release\n')
    writeFileSync(join(root, 'bin/git'), `#!/bin/bash
echo "git $*" >> "$CALLS"
case "$*" in
  'rev-parse HEAD') echo '${sha}' ;;
  'branch --show-current') echo codex/fixture ;;
  'status --porcelain --untracked-files=normal') [[ "$FAIL_STEP" != dirty ]] || echo ' M dirty' ;;
  'config --path --get core.hooksPath') echo .githooks ;;
  'merge-base --is-ancestor origin/main '*) [[ "$FAIL_STEP" != stale ]] ;;
  '-c core.hooksPath='*' push '*) [[ "$FAIL_STEP" != push ]] ;;
  'fetch origin main') [[ "$FAIL_STEP" != fetch ]] ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    writeFileSync(join(root, 'bin/gh'), `#!/bin/bash
echo "gh $*" >> "$CALLS"
case "$*" in
  'repo view '*) echo fixture/repo ;;
  'issue view '*) [[ "$FAIL_STEP" != issue ]] ;;
  'pr view '*'--json body'*) [[ "$FAIL_STEP" != body ]] && echo '关联 #1083' ;;
  'pr view '*) echo "$PR_META" ;;
  'pr create '*|'pr merge '*) [[ "$FAIL_STEP" != remote ]] ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    const calls = join(root, 'calls')
    const result = spawnSync('bash', ['scripts/verified-pr.sh', ...(mode === 'create' ? ['create', 'Release', join(root, 'body.md')] : ['merge', '123'])], {
      cwd: root, encoding: 'utf8', env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, CALLS: calls, FAIL_STEP: '', PR_META: JSON.stringify({headRefOid: sha, baseRefName:'main', state:'OPEN', isDraft:false, isCrossRepository:false}), ...overrides },
    })
    return { ...result, calls: readFileSync(calls, 'utf8') }
  } finally { rmSync(root, { recursive: true, force: true }) }
}
test('clean task branch creates PR without running or claiming CI', () => {
  const result = run('create')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, / push -u origin codex\/fixture/)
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
