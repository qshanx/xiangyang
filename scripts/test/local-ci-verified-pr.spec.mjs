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
    writeFileSync(join(root, 'scripts/pr-agent-review.mjs'), `import {appendFileSync} from 'node:fs';const step=process.argv[2]==='run'?'review':'review-verify';appendFileSync(process.env.CALLS,step+'\\n');if(process.env.FAIL_STEP===step)process.exit(1)\n`)
    for (const [file, step] of [['local-ci.sh', 'verify'], ['publish-local-ci.sh', 'publish'], ['require-successful-ci.sh', 'trust']]) {
      writeFileSync(join(root, 'scripts', file), `#!/bin/bash\necho '${step}' >> "$CALLS"\n[[ "$FAIL_STEP" != '${step}' ]]\n`)
    }
    writeFileSync(join(root, 'body.md'), '关联 #675\nCI repair\n')
    writeFileSync(join(root, 'bin/git'), `#!/bin/bash
echo "git $*" >> "$CALLS"
case "$*" in
  'rev-parse HEAD') echo '${sha}' ;;
  'branch --show-current') echo codex/fixture ;;
  'merge-base --is-ancestor origin/main '* ) [[ "$FAIL_STEP" != stale ]] ;;
  'push '* ) [[ "$FAIL_STEP" != push ]] ;;
  'fetch origin main') exit 0 ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    writeFileSync(join(root, 'bin/gh'), `#!/bin/bash
echo "gh $*" >> "$CALLS"
case "$*" in
  'repo view '*) echo fixture/repo ;;
  'issue view '*) [[ "$FAIL_STEP" != issue ]] ;;
  'pr view '*'--json body'*)
    if [[ -f "$CALLS.body" && "$FAIL_STEP" == body-drift ]]; then echo '关联 #999'; else echo '关联 #675'; fi
    touch "$CALLS.body" ;;
  'pr view '*) echo "$PR_META" ;;
  'pr create '*|'pr merge '*) exit 0 ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    const calls = join(root, 'calls')
    const result = spawnSync('bash', ['scripts/verified-pr.sh', ...(mode === 'create' ? ['create', 'CI repair', join(root, 'body.md')] : ['merge', '123'])], {
      cwd: root, encoding: 'utf8', env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, GH_TOKEN: 'fixture', CALLS: calls, FAIL_STEP: '', PR_META: JSON.stringify({headRefOid: sha, baseRefName:'main', state:'OPEN', isDraft:false, isCrossRepository:false}), ...overrides },
    })
    return { ...result, calls: readFileSync(calls, 'utf8') }
  } finally { rmSync(root, { recursive: true, force: true }) }
}

test('PR creation publishes and verifies CI before creating the PR', () => {
  const result = run('create')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, /publish\ntrust\ngit fetch origin main\nverify\n/)
  assert.ok(result.calls.indexOf('git push') < result.calls.indexOf('publish'))
  assert.ok(result.calls.indexOf('trust') < result.calls.indexOf('gh pr create'))
  assert.ok(result.calls.indexOf('review\n') < result.calls.indexOf('git push'))
  assert.ok(result.calls.indexOf('review-verify') < result.calls.indexOf('gh pr create'))
})
test('failed CI, push, signing or verification cannot create or merge a PR', () => {
  for (const mode of ['create', 'merge']) {
    for (const step of ['verify', 'review', 'review-verify', 'publish', 'trust', ...(mode === 'create' ? ['push', 'issue'] : ['stale', 'body-drift'])]) {
      const result = run(mode, { FAIL_STEP: step })
      assert.notEqual(result.status, 0, `${mode} ${step}`)
      assert.doesNotMatch(result.calls, /gh pr (create|merge) /)
    }
  }
})
test('merge checks the PR identity, current main and pins the tested head', () => {
  const result = run('merge')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, /git fetch origin main/)
  assert.match(result.calls, new RegExp(`gh pr merge 123 --repo fixture/repo --merge --match-head-commit ${sha}`))
  for (const override of [{ headRefOid: 'b'.repeat(40) }, {baseRefName:'other'}, {state:'MERGED'}, {isDraft:true}, {isCrossRepository:true}]) {
    const rejected = run('merge', { PR_META: JSON.stringify({headRefOid:sha, baseRefName:'main', state:'OPEN', isDraft:false, isCrossRepository:false, ...override}) })
    assert.notEqual(rejected.status, 0)
    assert.doesNotMatch(rejected.calls, /publish|gh pr merge /)
  }
})
