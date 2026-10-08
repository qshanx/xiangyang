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
    mkdirSync(join(root, '.runtime/local-ci'), { recursive: true })
    writeFileSync(join(root, '.runtime/local-ci/scope'), 'config\n')
    writeFileSync(join(root, 'scripts/local-ci-attestation.mjs'), `import {appendFileSync} from 'node:fs';appendFileSync(process.env.CALLS,'signing-preflight\\n');if(process.env.FAIL_STEP==='signing-preflight')process.exit(1);\n`)
    copyFileSync(new URL('../verified-pr.sh', import.meta.url), join(root, 'scripts/verified-pr.sh'))
    writeFileSync(join(root, 'scripts/pr-agent-review.mjs'), `import {appendFileSync,existsSync,writeFileSync,readFileSync} from 'node:fs';const step=process.argv[2]==='run'?'review':'review-verify';appendFileSync(process.env.CALLS,step+'\\n');if(process.env.EXPECT_REVIEW_BODY&&readFileSync(process.argv[3],'utf8')!==process.env.EXPECT_REVIEW_BODY){console.error('PR body bytes changed');process.exit(1)};if(process.env.FAIL_STEP===step)process.exit(1);if(step==='review'&&['main-during-review','head-during-review','proof-during-review'].includes(process.env.FAIL_STEP))writeFileSync(process.env.CALLS+'.'+process.env.FAIL_STEP,'changed');if(step==='review-verify'&&existsSync(process.env.CALLS+'.local-main-changed'))process.exit(1)\n`)
    for (const [file, step] of [['local-ci.sh', 'verify'], ['publish-local-ci.sh', 'publish'], ['require-successful-ci.sh', 'trust']]) {
      writeFileSync(join(root, 'scripts', file), `#!/bin/bash\necho '${step}' >> "$CALLS"\n[[ "$FAIL_STEP" != '${step}' ]] || exit 1\n[[ '${step}' != verify || ! -f "$CALLS.proof-during-review" ]]\n`)
    }
    writeFileSync(join(root, 'body.md'), '关联 #675\nCI repair\n')
    writeFileSync(join(root, 'bin/git'), `#!/bin/bash
echo "git $*" >> "$CALLS"
case "$*" in
  'rev-parse HEAD') if [[ -f "$CALLS.head-during-review" ]]; then echo '${'b'.repeat(40)}'; else echo '${sha}'; fi ;;
  'branch --show-current') echo codex/fixture ;;
  'rev-parse HEAD^{tree}') echo 'cccccccccccccccccccccccccccccccccccccccc' ;;
  'merge-base --is-ancestor origin/main '* ) [[ "$FAIL_STEP" != stale ]] ;;
  'push '* ) [[ "$FAIL_STEP" != push ]] ;;
  'fetch origin main') if [[ -f "$CALLS.main-during-review" ]]; then touch "$CALLS.local-main-changed"; fi; exit 0 ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    writeFileSync(join(root, 'bin/gh'), `#!/bin/bash
echo "gh $*" >> "$CALLS"
case "$*" in
  'repo view '*) echo fixture/repo ;;
  'issue view '*) [[ "$FAIL_STEP" != issue ]] ;;
  'pr view '*'--json body'*)
    if [[ -f "$CALLS.body" && "$FAIL_STEP" == body-drift ]]; then echo '{"body":"关联 #999\\n"}'; else printf '%s\\n' "$PR_BODY_JSON"; fi
    touch "$CALLS.body" ;;
  'pr view '*) echo "$PR_META" ;;
  'pr create '*|'pr merge '*) exit 0 ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    const calls = join(root, 'calls')
    const result = spawnSync('bash', ['scripts/verified-pr.sh', ...(mode === 'create' ? ['create', 'CI repair', join(root, 'body.md')] : ['merge', '123'])], {
      cwd: root, encoding: 'utf8', env: { ...process.env, PATH: `${root}/bin:${process.env.PATH}`, GH_TOKEN: 'fixture', CALLS: calls, FAIL_STEP: '', PR_BODY_JSON: JSON.stringify({body: '关联 #675\n'}), PR_META: JSON.stringify({headRefOid: sha, baseRefName:'main', state:'OPEN', isDraft:false, isCrossRepository:false}), ...overrides },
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
  assert.match(result.calls, /review\ngit fetch origin main\nverify\ngit rev-parse HEAD\nreview-verify\ngit push/)
  assert.equal(result.calls.match(/review-verify\n/g)?.length, 2)
  assert.ok(result.calls.indexOf('signing-preflight') < result.calls.indexOf('review\n'))
  assert.ok(result.calls.indexOf('review-verify') < result.calls.indexOf('gh pr create'))
})
test('main, head or CI proof changes during review stop creation before push or publication', () => {
  for (const step of ['main-during-review', 'head-during-review', 'proof-during-review']) {
    const result = run('create', { FAIL_STEP: step })
    assert.notEqual(result.status, 0, step)
    assert.doesNotMatch(result.calls, /git push|publish\n|trust\n|gh pr create /, step)
    assert.match(result.calls, /review\ngit fetch origin main\nverify\n/)
  }
})
test('failed CI, push, signing or verification cannot create or merge a PR', () => {
  for (const mode of ['create', 'merge']) {
    for (const step of ['verify', 'signing-preflight', 'review', 'review-verify', 'publish', 'trust', ...(mode === 'create' ? ['push', 'issue'] : ['stale', 'body-drift'])]) {
      const result = run(mode, { FAIL_STEP: step })
      assert.notEqual(result.status, 0, `${mode} ${step}`)
      assert.doesNotMatch(result.calls, /gh pr (create|merge) /)
      if (step === 'signing-preflight') assert.doesNotMatch(result.calls, /review\n|git push|publish\n/)
    }
  }
})
test('merge checks the PR identity, current main and pins the tested head', () => {
  for (const body of ['关联 #675', '关联 #675\n', '关联 #675\n\n', '关联 #675\r\n中文 "正文"\r\n']) {
    const preserved = run('merge', { PR_BODY_JSON: JSON.stringify({body}), EXPECT_REVIEW_BODY: body })
    assert.equal(preserved.status, 0, preserved.stderr)
  }
  const result = run('merge', { EXPECT_REVIEW_BODY: '关联 #675\n' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.calls, /git fetch origin main/)
  assert.match(result.calls, new RegExp(`gh pr merge 123 --repo fixture/repo --merge --match-head-commit ${sha}`))
  for (const override of [{ headRefOid: 'b'.repeat(40) }, {baseRefName:'other'}, {state:'MERGED'}, {isDraft:true}, {isCrossRepository:true}]) {
    const rejected = run('merge', { PR_META: JSON.stringify({headRefOid:sha, baseRefName:'main', state:'OPEN', isDraft:false, isCrossRepository:false, ...override}) })
    assert.notEqual(rejected.status, 0)
    assert.doesNotMatch(rejected.calls, /publish|gh pr merge /)
  }
})
