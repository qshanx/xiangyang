import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
test('reuse full local evidence across worktrees and equal trees without remote status', () => {
  const temp = mkdtempSync(join(tmpdir(), 'ci-proof-test-'))
  const root = join(temp, 'repo'), sibling = join(temp, 'tested'), bin = join(temp, 'bin')
  for (const path of [root, bin, join(root, 'scripts'), join(root, 'frontend/src'), join(root, 'backend/src/auth')]) mkdirSync(path, { recursive: true })
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
  const run = (command, args, cwd = root) => {
    const result = spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...env, GIT_CONFIG_GLOBAL: '/dev/null', PATH: `${bin}:${env.PATH}` } })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    return result.stdout.trim()
  }
  const git = (...args) => run('git', ['-c', 'core.hooksPath=/dev/null', ...args])
  const plan = () => JSON.parse(run(process.execPath, ['scripts/local-ci-plan.mjs']))
  try {
    for (const name of ['local-ci-plan.mjs', 'local-ci-proof.mjs']) copyFileSync(new URL(`../${name}`, import.meta.url), join(root, 'scripts', name))
    writeFileSync(join(root, '.gitignore'), '.runtime/\n')
    writeFileSync(join(root, 'frontend/src/page.vue'), 'old\n')
    writeFileSync(join(root, 'backend/src/auth/auth.ts'), 'old\n')
    git('init', '-q'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid')
    git('add', '.'); git('commit', '-qm', 'verified code')
    const baseline = git('rev-parse', 'HEAD')
    assert.equal(plan().scope, 'full', 'absence of proof must fail closed')
    git('worktree', 'add', '--detach', sibling, baseline)
    mkdirSync(join(sibling, '.runtime/local-ci'), { recursive: true })
    writeFileSync(join(sibling, '.runtime/local-ci/success'), `${baseline} ${process.version}\n`)
    writeFileSync(join(sibling, '.runtime/local-ci/scope'), 'full\n')
    git('commit', '--allow-empty', '-qm', 'rebased identical code')
    let result = plan()
    assert.equal(result.scope, 'docs')
    assert.equal(result.base, baseline)
    assert.equal(result.source, 'local')
    git('worktree', 'remove', '--force', sibling)
    writeFileSync(join(root, 'frontend/src/page.vue'), 'new\n')
    result = plan()
    assert.equal(result.scope, 'frontend', 'removing a tested worktree must not erase its evidence')
    assert.deepEqual(result.files, ['frontend/src/page.vue'])
    run(process.execPath, ['scripts/local-ci-proof.mjs', 'revoke'])
    assert.equal(plan().scope, 'full', 'a cancelled full run cannot downgrade using another equal-tree proof')
    git('add', '.'); git('commit', '-qm', 'frontend fix')
    assert.equal(plan().scope, 'frontend', 'a new targeted fix uses the last successful baseline')
    writeFileSync(join(root, 'backend/src/auth/auth.ts'), 'changed shared authentication\n')
    assert.equal(plan().scope, 'full', 'shared code still requires the full gate')
    git('restore', 'backend/src/auth/auth.ts')
    writeFileSync(join(root, 'unmapped.txt'), 'unknown\n')
    assert.equal(plan().scope, 'full', 'untracked unknown code must not disappear from the plan')
    rmSync(join(root, 'unmapped.txt'))
    const proofPath = join(root, '.git/local-ci-proofs', `${baseline}.json`)
    const proof = JSON.parse(readFileSync(proofPath, 'utf8'))
    writeFileSync(proofPath, JSON.stringify({ ...proof, environment: 'other runtime' }))
    assert.equal(plan().scope, 'full')
    writeFileSync(proofPath, JSON.stringify({ ...proof, tree: '0'.repeat(40) }))
    assert.equal(plan().scope, 'full')
    writeFileSync(proofPath, JSON.stringify({ ...proof, state: 'revoked' }))
    assert.equal(plan().scope, 'full', 'failed or cancelled reruns cannot be reused')
  } finally { rmSync(temp, { recursive: true, force: true }) }
})
