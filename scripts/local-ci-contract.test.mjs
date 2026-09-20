import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

// A pre-push caller's GIT_DIR must not redirect fixture commands to the real repo.
const fixtureEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))

// Exercise the real gate with cheap stand-ins for expensive project checks.
test('CI binds success to a clean commit and fails closed after a failed rerun', () => {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-ci-contract-'))
  const run = (cmd, args, env = {}) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', env: { ...fixtureEnv, GIT_CONFIG_GLOBAL: '/dev/null', TMPDIR: root, ...env } })
  const git = (...args) => { const r = run('git', ['-c', 'core.hooksPath=/dev/null', ...args]); assert.equal(r.status, 0, r.stderr); return r.stdout.trim() }
  const put = (path, value) => writeFileSync(join(root, path), value, { mode: 0o755 })
  try {
    for (const path of ['scripts', 'backend/scripts', 'frontend', 'ocr-service', 'prototypes/ai-gateway-prototype', 'bin', '.githooks']) mkdirSync(join(root, path), { recursive: true })
    put('scripts/local-ci-proof.mjs', readFileSync(new URL('./local-ci-proof.mjs', import.meta.url)))
    put('scripts/local-ci-serial.mjs', readFileSync(new URL('./local-ci-serial.mjs', import.meta.url)))
    put('scripts/local-ci.sh', readFileSync(new URL('./local-ci.sh', import.meta.url)))
    put('.githooks/pre-push', readFileSync(new URL('../.githooks/pre-push', import.meta.url)))
    put('.githooks/worktree-pre-push', readFileSync(new URL('../.githooks/worktree-pre-push', import.meta.url)))
    put('scripts/local-ci-env.sh', 'export PATH="$PWD/bin:$PATH"\n')
    put('scripts/local-ci-plan.mjs', 'const scope=process.env.FIXTURE_SCOPE||"full";console.log(JSON.stringify({scope,components:JSON.parse(process.env.FIXTURE_COMPONENTS||`["${scope}"]`)}))\n')
    put('scripts/local-ci-install.mjs', 'import {execFileSync} from "node:child_process";execFileSync("npm",["ci"],{stdio:"inherit"})\n')
    for (const path of ['scripts/repository-safety-check.sh', 'backend/scripts/test-with-isolated-postgres.sh', 'scripts/run-core-learning-ci.sh', 'scripts/local-ci-browser.sh']) put(path, 'exit 0\n')
    put('scripts/local-ci-config.sh', 'if [ "${FAIL_CONFIG:-}" = 1 ]; then exit 1; fi\nexit 0\n')
    put('scripts/run-core-learning-ci.sh', 'if [ "${FAIL_CORE:-}" = 1 ]; then exit 1; fi\nexit 0\n')
    put('bin/npm', '#!/bin/sh\nif [ -n "${GIT_DIR:-}" ] || [ -n "${GIT_WORK_TREE:-}" ]; then echo "Git hook environment leaked into CI" >&2; exit 1; fi\nif [ "${FAIL_CI:-}" = 1 ]; then exit 1; fi\nif [ "${SLOW_CI_ONCE:-}" = 1 ] && [ ! -f "$SLOW_CI_MARKER" ]; then touch "$SLOW_CI_MARKER"; sleep 16; fi\nexit 0\n')
    put('.gitignore', '.runtime/\nxiangyang-ci-*.lock/\n')
    assert.match(readFileSync(new URL('../.githooks/pre-push', import.meta.url), 'utf8'), /unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX/)
    git('init', '-q'); git('config', 'user.email', 'ci-test@example.invalid'); git('config', 'user.name', 'CI test')
    git('add', '.'); git('commit', '-qm', 'fixture')
    assert.equal(run('bash', ['scripts/local-ci.sh', '--check', 'gateway'], { FAIL_CI: '1' }).status, 1)
    assert.equal(run('bash', ['scripts/local-ci.sh', '--check', 'gateway']).status, 0)
    assert.equal(existsSync(join(root, '.runtime/local-ci/success')), false, 'diagnostics must never certify HEAD')
    assert.notEqual(run('bash', ['scripts/local-ci.sh', '--verify']).status, 0)
    const partial = run('bash', ['scripts/local-ci.sh'], { FIXTURE_SCOPE: 'partial', FIXTURE_COMPONENTS: '["gateway","ocr"]' })
    assert.equal(partial.status, 0, partial.stdout + partial.stderr)
    assert.equal(existsSync(join(root, '.runtime/local-ci/scope')), true, partial.stdout + partial.stderr)
    assert.equal(readFileSync(join(root, '.runtime/local-ci/scope'), 'utf8').trim(), 'partial', 'cross-component checks certify the completed partial gate')
    rmSync(join(root, '.runtime/local-ci/success')); rmSync(join(root, '.runtime/local-ci/scope'))
    let r = run('bash', ['scripts/local-ci.sh'], { GIT_DIR: join(root, '.git'), GIT_WORK_TREE: root }); assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.equal(run('bash', ['scripts/local-ci.sh', '--verify']).status, 0)
    const certificate = readFileSync(join(root, '.runtime/local-ci/success'), 'utf8')
    assert.equal(run('bash', ['scripts/local-ci.sh', '--check', 'gateway']).status, 0)
    assert.equal(readFileSync(join(root, '.runtime/local-ci/success'), 'utf8'), certificate)
    assert.notEqual(run('bash', ['scripts/local-ci.sh', '--check', 'invalid']).status, 0)
    assert.equal(run('bash', ['scripts/local-ci.sh', '--full']).status, 2, 'full overrides require a recorded reason')
    assert.equal(run('bash', ['scripts/local-ci.sh', '--full', '--reason', ' ']).status, 2)
    const heartbeatMarker = `${root}-heartbeat`
    const heartbeat = run('bash', ['scripts/local-ci.sh', '--full', '--reason', 'contract fixture'], { SLOW_CI_ONCE: '1', SLOW_CI_MARKER: heartbeatMarker })
    assert.equal(heartbeat.status, 0, heartbeat.stdout + heartbeat.stderr)
    assert.match(heartbeat.stdout, /… install-backend 仍在运行/)
    rmSync(heartbeatMarker, { force: true })
    const configFailure = run('bash', ['scripts/local-ci.sh', '--full', '--reason', 'contract fixture'], { FAIL_CONFIG: '1' })
    assert.notEqual(configFailure.status, 0, 'full checks must fail when CI configuration contracts fail')
    assert.equal(existsSync(join(root, '.runtime/local-ci/success')), false)
    const coreFailure = run('bash', ['scripts/local-ci.sh', '--full', '--reason', 'contract fixture'], { FAIL_CORE: '1' })
    assert.notEqual(coreFailure.status, 0, 'core-learning failure must block the whole local gate')
    assert.equal(existsSync(join(root, '.runtime/local-ci/success')), false)
    r = run('bash', ['scripts/local-ci.sh']); assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.equal(run('bash', ['scripts/local-ci.sh'], { FAIL_CI: '1' }).status, 0, 'same clean SHA must reuse success without invoking npm')
    const oldSha = git('rev-parse', 'HEAD')
    put('change.txt', 'changed\n')
    assert.notEqual(run('bash', ['scripts/local-ci.sh', '--verify']).status, 0)
    r = run('bash', ['scripts/local-ci.sh']); assert.equal(r.status, 0, r.stderr)
    assert.equal(existsSync(join(root, '.runtime/local-ci/success')), false, 'dirty checks must not certify HEAD')
    git('add', '.'); git('commit', '-qm', 'new commit')
    r = run('bash', ['scripts/local-ci.sh']); assert.equal(r.status, 0, r.stderr)
    assert.equal(run('bash', ['scripts/local-ci.sh', '--verify']).status, 0)
    const push = input => spawnSync('bash', ['.githooks/pre-push', 'origin'], { cwd: root, input, encoding: 'utf8', env: fixtureEnv })
    const sha = git('rev-parse', 'HEAD'); const zero = '0'.repeat(40)
    assert.equal(push(`refs/heads/test ${sha} refs/heads/test ${zero}\n`).status, 0)
    git('config', 'xiangyang.previousHooksPath', join(root, '.githooks'))
    assert.equal(push(`refs/heads/test ${sha} refs/heads/test ${zero}\n`).status, 0, 'the local CI wrapper must not chain itself through previousHooksPath')
    git('config', '--unset-all', 'xiangyang.previousHooksPath')
    assert.notEqual(push(`refs/heads/test ${oldSha} refs/heads/test ${zero}\n`).status, 0)
    r = run('bash', ['scripts/local-ci.sh', '--full', '--reason', 'contract fixture'], { FAIL_CI: '1' })
    assert.notEqual(r.status, 0, 'failed installation must block')
    assert.equal(existsSync(join(root, '.runtime/local-ci/success')), false, 'failed rerun must revoke cached success')
    assert.equal(existsSync(join(root, '.runtime/local-ci/lock')), false, 'failure must clean lock')
    assert.equal(push(`(delete) ${zero} refs/heads/test ${sha}\n`).status, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('deployment requires an exact SHA and a successful local-ci status', () => {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-deploy-gate-'))
  try {
    const action = readFileSync(new URL('../.github/actions/require-local-ci/action.yml', import.meta.url), 'utf8')
    const script = action.split('      run: |\n')[1].split('\n').map(line => line.replace(/^        /, '')).join('\n')
    writeFileSync(join(root, 'gh'), '#!/bin/sh\nprintf "%s\\n" "$MOCK_STATE"\nexit "${MOCK_EXIT:-0}"\n', { mode: 0o755 })
    const check = (state, sha = 'a'.repeat(40), apiExit = '0') => spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
      encoding: 'utf8', env: { ...process.env, PATH: `${root}:${process.env.PATH}`, DEPLOY_SHA: sha, GITHUB_REPOSITORY: 'fixture/repo', MOCK_STATE: state, MOCK_EXIT: apiExit },
    })
    assert.equal(check('success').status, 0)
    for (const state of ['missing', 'pending', 'failure', 'error']) assert.notEqual(check(state).status, 0)
    assert.notEqual(check('success', 'main').status, 0)
    assert.notEqual(check('success', 'a'.repeat(40), '1').status, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
