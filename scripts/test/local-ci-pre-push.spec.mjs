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
      input: `refs/tags/release-fixture ${sha} refs/tags/release-fixture ${'0'.repeat(40)}\n`,
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    rmSync(join(sibling, '.runtime/local-ci/success'))
    const denied = run('bash', [join(root, '.githooks/pre-push'), 'origin'], sibling, {
      env: { ...env, GIT_DIR: join(root, '.git'), GIT_WORK_TREE: root },
      input: `refs/tags/release-fixture ${sha} refs/tags/release-fixture ${'0'.repeat(40)}\n`,
    })
    assert.notEqual(denied.status, 0, 'release tag requires the pushing worktree proof')
    writeFileSync(join(sibling, '.runtime/local-ci/success'), 'fixture partial proof\n')
    git('init', '--bare', '-q', remote)
    git('config', 'core.hooksPath', join(root, '.githooks'))
    // Actual git push runs the shared executable hook in the linked worktree.
    const push = run('git', ['push', remote, 'HEAD:refs/tags/release-fixture'], sibling)
    assert.equal(push.status, 0, push.stdout + push.stderr)
    assert.equal(run('git', ['--git-dir', remote, 'rev-parse', 'refs/tags/release-fixture'], root).stdout.trim(), sha)
  } finally { rmSync(temp, { recursive: true, force: true }) }
})

test('task pushes stay clean without CI while direct main pushes retain CI checks', () => {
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
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Test')
    git('add', '.'); git('commit', '-qm', 'baseline')
    git('worktree', 'add', '-b', 'task', sibling)
    const sha = git('rev-parse', 'HEAD')
    const input = `refs/heads/task ${sha} refs/heads/task ${'0'.repeat(40)}\n`
    const push = (scope, blocked = false) => run('bash', [join(root, '.githooks/pre-push'), 'origin'], sibling, {
      input, env: { ...env, CI_SCOPE: scope, CI_BLOCKED: String(blocked), CI_MARKER: marker },
    })
    assert.equal(push('full').status, 0)
    assert.equal(existsSync(marker), false, 'task branch does not run CI before PR')
    const custom = join(temp, 'custom-hooks'); mkdirSync(custom)
    writeFileSync(join(custom, 'pre-push'), '#!/bin/sh\n# bash .githooks/worktree-pre-push\nexit 7\n', { mode: 0o755 })
    const customDenied = run('bash', [join(root, '.githooks/pre-push'), 'origin'], sibling, {
      input, env: { ...env, XIANGYANG_ADDITIONAL_HOOKS_PATH: custom, CI_SCOPE: 'backend', CI_BLOCKED: 'false', CI_MARKER: marker },
    })
    assert.notEqual(customDenied.status, 0, 'existing custom hook is retained')
    git('config', 'xiangyang.previousHooksPath', custom)
    const samePathDenied = run('bash', [join(root, '.githooks/pre-push'), 'origin'], sibling, {
      input, env: { ...env, XIANGYANG_ADDITIONAL_HOOKS_PATH: custom, CI_SCOPE: 'backend', CI_BLOCKED: 'false', CI_MARKER: marker },
    })
    assert.notEqual(samePathDenied.status, 0, 'custom hook remains enforced when both configured paths coincide')
    git('config', '--unset', 'xiangyang.previousHooksPath')
    writeFileSync(join(sibling, 'dirty.txt'), 'uncommitted')
    assert.notEqual(push('backend').status, 0, 'dirty task worktree is rejected')
    rmSync(join(sibling, 'dirty.txt'))
    git('config', 'xiangyang.integrationWorktree', root)
    git('update-ref', 'refs/remotes/origin/main', sha)
    const mainInput = `refs/heads/main ${sha} refs/heads/main ${'0'.repeat(40)}\n`
    const mainPush = (scope, blocked = false) => run('bash', [join(root, '.githooks/pre-push'), 'origin'], root, {
      input: mainInput, env: { ...env, CI_SCOPE: scope, CI_BLOCKED: String(blocked), CI_MARKER: marker },
    })
    assert.notEqual(mainPush('full').status, 0)
    assert.equal(existsSync(marker), false, 'unapproved full CI does not start')
    assert.equal(mainPush('backend').status, 0)
    assert.equal(existsSync(marker), true, 'direct main push still requires CI')
  } finally { rmSync(temp, { recursive: true, force: true }) }
})
