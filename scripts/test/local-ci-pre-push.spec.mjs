import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, chmodSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

test('shared hook verifies the pushing worktree and reuses its partial proof', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ci-push-worktree-'))
  const root = join(temp, 'main'), sibling = join(temp, 'task'), remote = join(temp, 'remote.git')
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  env.GIT_CONFIG_SYSTEM = '/dev/null'
  env.GIT_CONFIG_NOSYSTEM = '1'
  env.GIT_ATTR_NOSYSTEM = '1'
  env.XDG_CONFIG_HOME = '/dev/null'
  const run = (cmd, args, cwd = root, extra = {}) => spawnSync(cmd, args, { cwd, encoding: 'utf8', env, ...extra })
  const git = (...args) => { const r = run('git', ['-c', 'core.hooksPath=/dev/null', ...args]); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() }
  try {
    mkdirSync(join(root, '.githooks'), { recursive: true })
    mkdirSync(join(root, 'scripts'))
    for (const name of ['pre-push', 'worktree-pre-push']) copyFileSync(new URL(`../../.githooks/${name}`, import.meta.url), join(root, '.githooks', name))
    chmodSync(join(root, '.githooks/pre-push'), 0o755)
    writeFileSync(join(root, 'scripts/local-ci.sh'), '#!/bin/bash\nif [[ "$1" == --verify && -f .runtime/local-ci/success ]]; then exit 0; fi\necho "unexpected rerun or wrong worktree" >&2\nexit 1\n')
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    git('init', '-q'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Test')
    git('add', '.'); git('commit', '-qm', 'baseline')
    git('worktree', 'add', '-b', 'task', sibling)
    mkdirSync(join(sibling, '.runtime/local-ci'), { recursive: true })
    writeFileSync(join(sibling, '.runtime/local-ci/success'), 'fixture partial proof\n')
    const sha = git('rev-parse', 'HEAD')
    // An inherited parent-worktree environment must not redirect the shared hook.
    const result = run('bash', [join(root, '.githooks/pre-push'), 'origin'], sibling, {
      env: { ...env, GIT_DIR: join(root, '.git'), GIT_WORK_TREE: root },
      input: `refs/heads/task ${sha} refs/heads/task ${'0'.repeat(40)}\n`,
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    git('init', '--bare', '-q', remote)
    git('config', 'core.hooksPath', join(root, '.githooks'))
    // Actual git push runs the shared executable hook in the linked worktree.
    const push = run('git', ['push', remote, 'HEAD:refs/heads/task'], sibling)
    assert.equal(push.status, 0, push.stdout + push.stderr)
  } finally { rmSync(temp, { recursive: true, force: true }) }
})

test('pre-push stops before unverified full CI and only starts an eligible partial plan', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ci-push-plan-'))
  const root = join(temp, 'main'), sibling = join(temp, 'task')
  const marker = join(temp, 'ci-runs')
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
  env.GIT_CONFIG_SYSTEM = '/dev/null'
  env.GIT_CONFIG_NOSYSTEM = '1'
  env.GIT_ATTR_NOSYSTEM = '1'
  env.XDG_CONFIG_HOME = '/dev/null'
  const run = (cmd, args, cwd = root, extra = {}) => spawnSync(cmd, args, { cwd, encoding: 'utf8', env, ...extra })
  const git = (...args) => { const result = run('git', ['-c', 'core.hooksPath=/dev/null', ...args]); assert.equal(result.status, 0, result.stderr); return result.stdout.trim() }
  try {
    mkdirSync(join(root, '.githooks'), { recursive: true })
    mkdirSync(join(root, 'scripts'))
    for (const name of ['pre-push', 'worktree-pre-push']) copyFileSync(new URL(`../../.githooks/${name}`, import.meta.url), join(root, '.githooks', name))
    writeFileSync(join(root, 'scripts/local-ci.sh'), `#!/bin/bash
case "\${1:-}" in
  --verify) test -f .runtime/local-ci/success ;;
  --plan) printf '{"scope":"%s","components":["%s"],"blocked":%s}\n' "$CI_SCOPE" "$CI_SCOPE" "$CI_BLOCKED" ;;
  *) echo run >> "$CI_MARKER"; mkdir -p .runtime/local-ci; touch .runtime/local-ci/success ;;
esac
`)
    writeFileSync(join(root, 'scripts/pr-agent-review.mjs'), 'process.exit(process.argv[2] === "verify" && process.env.REVIEW_VALID === "1" ? 0 : 1)\n')
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    git('init', '-q'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Test')
    git('add', '.'); git('commit', '-qm', 'baseline')
    git('worktree', 'add', '-b', 'task', sibling)
    const sha = git('rev-parse', 'HEAD')
    const input = `refs/heads/task ${sha} refs/heads/task ${'0'.repeat(40)}\n`
    const push = (scope, blocked = false) => run('bash', [join(root, '.githooks/pre-push'), 'origin'], sibling, {
      input, env: { ...env, CI_SCOPE: scope, CI_BLOCKED: String(blocked), CI_MARKER: marker },
    })
    assert.notEqual(push('full').status, 0)
    assert.notEqual(push('full', true).status, 0)
    assert.notEqual(push('backend', true).status, 0)
    assert.equal(existsSync(marker), false, 'full must not start CI')
    const specialRef = 'refs/heads/codex/issue1154-desktop-stream-slice'
    const body = join(temp, 'body.md'), otherBody = join(temp, 'other.md')
    writeFileSync(body, '关联 #1154\n'); writeFileSync(otherBody, '关联 #675\n')
    const specialEnv = { ...env, XIANGYANG_ISSUE1154_DESKTOP_SHA: sha, XIANGYANG_ISSUE1154_REVIEW_BODY: body, XIANGYANG_ISSUE1154_REVIEW_RECEIPT: 'receipt', REVIEW_VALID: '1', CI_SCOPE: 'full', CI_BLOCKED: 'false', CI_MARKER: marker }
    const special = run('bash', [join(root, '.githooks/pre-push'), 'origin', 'https://github.com/Seekers2001/xiangyang.git'], sibling, {
      input: `${specialRef} ${sha} ${specialRef} ${'0'.repeat(40)}\n`,
      env: specialEnv,
    })
    assert.equal(special.status, 0, special.stdout + special.stderr)
    const badRemote = run('bash', [join(root, '.githooks/pre-push'), 'alternate', 'https://example.invalid/repo.git'], sibling, { input: `${specialRef} ${sha} ${specialRef} ${'0'.repeat(40)}\n`, env: specialEnv })
    assert.notEqual(badRemote.status, 0, 'another remote is rejected')
    const badReview = run('bash', [join(root, '.githooks/pre-push'), 'origin', 'https://github.com/Seekers2001/xiangyang.git'], sibling, { input: `${specialRef} ${sha} ${specialRef} ${'0'.repeat(40)}\n`, env: { ...specialEnv, REVIEW_VALID: '0' } })
    assert.notEqual(badReview.status, 0, 'invalid review is rejected')
    const badIssue = run('bash', [join(root, '.githooks/pre-push'), 'origin', 'https://github.com/Seekers2001/xiangyang.git'], sibling, { input: `${specialRef} ${sha} ${specialRef} ${'0'.repeat(40)}\n`, env: { ...specialEnv, XIANGYANG_ISSUE1154_REVIEW_BODY: otherBody } })
    assert.notEqual(badIssue.status, 0, 'review for another issue is rejected')
    const other = run('bash', [join(root, '.githooks/pre-push'), 'origin'], sibling, {
      input, env: { ...env, XIANGYANG_ISSUE1154_DESKTOP_SHA: sha, CI_SCOPE: 'full', CI_BLOCKED: 'false', CI_MARKER: marker },
    })
    assert.notEqual(other.status, 0, 'another ref keeps CI protection')
    assert.equal(existsSync(marker), false, 'the exception never starts or certifies CI')
    mkdirSync(join(root, '.runtime/local-ci'), { recursive: true })
    writeFileSync(join(root, '.runtime/local-ci/automatic-paused'), 'user paused')
    assert.equal(push('full').status, 0, 'shared pause applies in linked worktree')
    assert.equal(existsSync(marker), false, 'pause must not start CI')
    rmSync(join(root, '.runtime/local-ci/automatic-paused'))
    const partial = push('backend')
    assert.equal(partial.status, 0, partial.stdout + partial.stderr)
    assert.equal(existsSync(marker), true, 'partial starts CI')
  } finally { rmSync(temp, { recursive: true, force: true }) }
})
