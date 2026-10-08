import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { issueAttestation, loadSignerRegistry, verifyStatuses } from '../local-ci-attestation.mjs'

const gate = resolve('scripts/require-successful-ci.sh')
const sha = 'a'.repeat(40)
const tree = 'b'.repeat(40)
const repository = 'fixture/repo'
const now = Math.floor(Date.now() / 1000)

function fixture(root) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const registryPath = join(root, 'signers.json')
  writeFileSync(registryPath, JSON.stringify({ version: 1, signers: [{
    id: 'fixture-2026',
    publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
    repositories: [repository], scopes: ['config'], runners: ['fixture-mac'],
    notBefore: '2025-01-01T00:00:00Z', notAfter: '2030-01-01T00:00:00Z',
  }] }))
  const registry = loadSignerRegistry(registryPath)
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' })
  const issue = (overrides = {}) => issueAttestation({
    repository, sha, tree, scope: 'config', runner: 'fixture-mac', keyId: 'fixture-2026',
    issuedAt: now - 60, expiresAt: now + 604_800, privateKey: privatePem, registry, ...overrides,
  })
  return { registryPath, registry, issue, privatePem }
}

test('signing preflight validates existing configuration without emitting a proof or key', () => {
  const root = mkdtempSync(join(tmpdir(), 'local-ci-preflight-'))
  try {
    const { registryPath, privatePem } = fixture(root)
    const keyPath = join(root, 'key.pem')
    writeFileSync(keyPath, privatePem)
    const check = (extra = {}, scope = 'config') => spawnSync(process.execPath, [
      resolve('scripts/local-ci-attestation.mjs'), 'preflight',
      '--repository', repository, '--sha', sha, '--tree', tree, '--scope', scope,
    ], { encoding: 'utf8', env: {
      ...process.env, LOCAL_CI_TRUSTED_SIGNERS_FILE: registryPath,
      LOCAL_CI_RUNNER_ID: 'fixture-mac', LOCAL_CI_SIGNER_ID: 'fixture-2026',
      LOCAL_CI_SIGNING_KEY_FILE: keyPath, LOCAL_CI_PROOF_TTL_SECONDS: '604800', ...extra,
    } })
    const passed = check()
    assert.equal(passed.status, 0, passed.stderr)
    assert.match(passed.stdout, /预检通过/)
    assert.doesNotMatch(passed.stdout + passed.stderr, /PRIVATE KEY|targetUrl|attest\/v1/)
    for (const name of ['LOCAL_CI_RUNNER_ID', 'LOCAL_CI_SIGNER_ID', 'LOCAL_CI_SIGNING_KEY_FILE']) {
      const missing = check({ [name]: '' })
      assert.notEqual(missing.status, 0)
      assert.ok(missing.stderr.includes(name))
    }
    assert.notEqual(check({ LOCAL_CI_RUNNER_ID: 'unknown' }).status, 0)
    assert.notEqual(check({ LOCAL_CI_PROOF_TTL_SECONDS: '-1' }).status, 0)
    assert.notEqual(check({}, 'backend').status, 0)
    writeFileSync(keyPath, generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }))
    assert.match(check().stderr, /公钥不匹配/)
    writeFileSync(keyPath, 'invalid fixture key')
    assert.notEqual(check().status, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('trusted proof is bound to repository, SHA, tree, scope, runner and expiry', () => {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-local-ci-proof-'))
  try {
    const { registry, issue } = fixture(root)
    const signed = issue()
    const statuses = [{ context: 'local-ci', state: 'success', target_url: signed.targetUrl }]
    assert.equal(verifyStatuses({ statuses, repository, sha, tree, registry, now }).keyId, 'fixture-2026')
    assert.throws(() => verifyStatuses({ statuses, repository, sha: 'c'.repeat(40), tree, registry, now }), /签名无效/)
    assert.throws(() => verifyStatuses({ statuses, repository, sha, tree: 'c'.repeat(40), registry, now }), /签名无效/)
    assert.throws(() => verifyStatuses({ statuses, repository: 'other/repo', sha, tree, registry, now }), /无权签发仓库/)
    const expired = issue({ issuedAt: now - 1_000, expiresAt: now - 1 })
    assert.throws(() => verifyStatuses({ statuses: [{ ...statuses[0], target_url: expired.targetUrl }], repository, sha, tree, registry, now }), /已过期/)
    const segments = signed.targetUrl.split('/')
    segments[segments.length - 1] = `${segments.at(-1).startsWith('A') ? 'B' : 'A'}${segments.at(-1).slice(1)}`
    const tampered = [{ ...statuses[0], target_url: segments.join('/') }]
    assert.throws(() => verifyStatuses({ statuses: tampered, repository, sha, tree, registry, now }), /签名无效/)
    const unknownSigner = [{ ...statuses[0], target_url: signed.targetUrl.replace('/fixture-2026/', '/self-reported/') }]
    assert.throws(() => verifyStatuses({ statuses: unknownSigner, repository, sha, tree, registry, now }), /未信任.*签发人/)
    assert.throws(() => verifyStatuses({ statuses: [{ context: 'local-ci', state: 'success' }], repository, sha, tree, registry, now }), /没有签名证明/)
    assert.throws(() => issue({ runner: 'developer-laptop' }), /未信任.*运行环境/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('deployment rejects a self-reported local-ci success without trusted proof', () => {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-local-ci-status-'))
  try {
    const { registryPath, issue } = fixture(root)
    const statusesPath = join(root, 'statuses.json')
    writeFileSync(join(root, 'gh'), `#!/bin/sh
if [ "\${MOCK_EXIT:-0}" != 0 ]; then exit "$MOCK_EXIT"; fi
case "$*" in
  *'/git/commits/'*) printf '%s\\n' "$MOCK_TREE" ;;
  *'/statuses?per_page=100'*) cat "$MOCK_STATUSES" ;;
  *) exit 2 ;;
esac
`, { mode: 0o755 })
    const check = (statuses, requestedSha = sha, extra = {}) => {
      writeFileSync(statusesPath, JSON.stringify(statuses))
      return spawnSync('bash', [gate, requestedSha], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${root}:${process.env.PATH}`,
        GITHUB_REPOSITORY: repository,
        GH_TOKEN: 'fixture-token',
        MOCK_TREE: tree,
        MOCK_STATUSES: statusesPath,
        LOCAL_CI_TRUSTED_SIGNERS_FILE: registryPath,
        ...extra,
      },
    })
    }
    const unsigned = [{ context: 'local-ci', state: 'success', target_url: null }]
    assert.notEqual(check(unsigned).status, 0, 'an unsigned status with the expected context must not authorize deployment')
    const signed = issue()
    assert.equal(check([{ context: 'local-ci', state: 'success', target_url: signed.targetUrl }]).status, 0)
    for (const state of ['pending', 'failure', 'error']) {
      const rerun = [
        { context: 'local-ci', state },
        { context: 'local-ci', state: 'success', target_url: signed.targetUrl },
      ]
      assert.notEqual(check(rerun).status, 0, `a newer ${state} must revoke the older signed success`)
    }
    const completedRerun = [
      { context: 'local-ci', state: 'success', target_url: signed.targetUrl },
      { context: 'local-ci', state: 'failure' },
      { context: 'local-ci', state: 'success', target_url: signed.targetUrl },
    ]
    assert.equal(check(completedRerun).status, 0, 'a newer signed success restores the same-SHA rerun')
    const invalidLatest = [
      { context: 'local-ci', state: 'success', target_url: null },
      { context: 'local-ci', state: 'success', target_url: signed.targetUrl },
    ]
    assert.notEqual(check(invalidLatest).status, 0, 'an invalid latest success must not fall back to older proof')
    assert.notEqual(check([{ context: 'local-ci', state: 'success', target_url: signed.targetUrl }], 'main').status, 0)
    assert.notEqual(check([{ context: 'local-ci', state: 'success', target_url: signed.targetUrl }], sha, { MOCK_EXIT: '1' }).status, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('read-aloud proof requires explicit signer scope permission and retains signature binding', () => {
  const root = mkdtempSync(join(tmpdir(), 'xiangyang-read-aloud-proof-'))
  try {
    const { registry, issue } = fixture(root)
    assert.throws(() => issue({ scope: 'read-aloud' }), /无权签发范围/)
    registry.signers[0].scopes.push('read-aloud')
    const signed = issue({ scope: 'read-aloud' })
    const statuses = [{ context: 'local-ci', state: 'success', target_url: signed.targetUrl }]
    assert.equal(verifyStatuses({ statuses, repository, sha, tree, registry, now }).scope, 'read-aloud')
    assert.throws(() => verifyStatuses({ statuses, repository, sha, tree: 'c'.repeat(40), registry, now }), /签名无效/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
