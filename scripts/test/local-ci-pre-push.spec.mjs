import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, chmodSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

test('shared hook verifies the pushing worktree and reuses its partial proof', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ci-push-worktree-'))
  const root = join(temp, 'main'), sibling = join(temp, 'task'), remote = join(temp, 'remote.git')
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  env.GIT_CONFIG_GLOBAL = '/dev/null'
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
