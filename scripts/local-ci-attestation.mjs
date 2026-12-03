import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const proofBase = 'https://local-ci.invalid/attest/v1/'
const shaPattern = /^[0-9a-f]{40}$/
const namePattern = /^[A-Za-z0-9._-]{1,32}$/
const scopes = new Set(['full', 'partial', 'docs', 'config', 'frontend', 'backend', 'ocr', 'gateway', 'coach-prompts', 'read-aloud'])
const maximumLifetimeSeconds = 30 * 24 * 60 * 60
const futureSkewSeconds = 5 * 60

function unix(value, label) {
  const seconds = Math.floor(new Date(value).getTime() / 1000)
  if (!Number.isSafeInteger(seconds)) throw new Error(`${label} 不是有效时间`)
  return seconds
}

function readJson(path, label) {
  try { return JSON.parse(readFileSync(path, 'utf8')) } catch { throw new Error(`无法读取${label}: ${path}`) }
}

export function loadSignerRegistry(path) {
  return validateSignerRegistry(readJson(path, '可信签发人配置'))
}

export function validateSignerRegistry(registry) {
  if (registry?.version !== 1 || !Array.isArray(registry.signers)) throw new Error('可信签发人配置格式无效')
  const ids = new Set()
  for (const signer of registry.signers) {
    if (!namePattern.test(signer?.id || '') || ids.has(signer.id)) throw new Error('可信签发人 id 无效或重复')
    ids.add(signer.id)
    if (typeof signer.publicKey !== 'string') throw new Error(`签发人 ${signer.id} 缺少公钥`)
    const key = createPublicKey(signer.publicKey)
    if (key.asymmetricKeyType !== 'ed25519') throw new Error(`签发人 ${signer.id} 必须使用 Ed25519 公钥`)
    if (!Array.isArray(signer.repositories) || !signer.repositories.length) throw new Error(`签发人 ${signer.id} 缺少仓库范围`)
    if (!Array.isArray(signer.scopes) || !signer.scopes.length || signer.scopes.some(scope => !scopes.has(scope))) throw new Error(`签发人 ${signer.id} 的 CI 范围无效`)
    if (!Array.isArray(signer.runners) || !signer.runners.length || signer.runners.some(runner => !namePattern.test(runner))) throw new Error(`签发人 ${signer.id} 的运行环境无效`)
    if (unix(signer.notBefore, 'notBefore') >= unix(signer.notAfter, 'notAfter')) throw new Error(`签发人 ${signer.id} 的有效期无效`)
  }
  return registry
}

function payload({ repository, sha, tree, scope, runner, issuedAt, expiresAt, keyId }) {
  return JSON.stringify({ version: 1, repository, sha, tree, scope, runner, issuedAt, expiresAt, keyId })
}

function signerFor(registry, keyId) {
  return registry.signers.find(signer => signer.id === keyId)
}

export function assertAllowed(signer, proof) {
  if (!signer) throw new Error(`未信任的 local-ci 签发人: ${proof.keyId}`)
  if (!signer.repositories.includes(proof.repository)) throw new Error(`签发人 ${proof.keyId} 无权签发仓库 ${proof.repository}`)
  if (!signer.scopes.includes(proof.scope)) throw new Error(`签发人 ${proof.keyId} 无权签发范围 ${proof.scope}`)
  if (!signer.runners.includes(proof.runner)) throw new Error(`未信任的 local-ci 运行环境: ${proof.runner}`)
  const notBefore = unix(signer.notBefore, 'notBefore')
  const notAfter = unix(signer.notAfter, 'notAfter')
  if (proof.issuedAt < notBefore || proof.expiresAt > notAfter) throw new Error(`local-ci 证明超出签发人 ${proof.keyId} 的有效期`)
}

export function issueAttestation({ repository, sha, tree, scope, runner, keyId, issuedAt, expiresAt, privateKey, registry }) {
  if (!repository?.includes('/')) throw new Error('仓库名必须为 owner/repo')
  if (!shaPattern.test(sha) || !shaPattern.test(tree)) throw new Error('提交或代码树 SHA 无效')
  if (!scopes.has(scope) || !namePattern.test(runner || '') || !namePattern.test(keyId || '')) throw new Error('签发参数无效')
  const proof = { repository, sha, tree, scope, runner, issuedAt, expiresAt, keyId }
  if (!Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt) || expiresAt <= issuedAt || expiresAt - issuedAt > maximumLifetimeSeconds) throw new Error('local-ci 证明有效期无效')
  const signer = signerFor(registry, keyId)
  assertAllowed(signer, proof)
  const key = createPrivateKey(privateKey)
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('local-ci 私钥必须使用 Ed25519')
  if (createPublicKey(key).export({ type: 'spki', format: 'pem' }) !== createPublicKey(signer.publicKey).export({ type: 'spki', format: 'pem' })) throw new Error('local-ci 私钥与可信签发人公钥不匹配')
  const signature = sign(null, Buffer.from(payload(proof)), key).toString('base64url')
  const targetUrl = `${proofBase}${[keyId, scope, runner, issuedAt.toString(36), expiresAt.toString(36), signature].map(encodeURIComponent).join('/')}`
  if (targetUrl.length > 255) throw new Error('local-ci 证明超出 GitHub status target_url 长度限制')
  return { targetUrl, description: `Signed local CI passed; scope=${scope}; signer=${keyId}`, proof }
}

function parseTargetUrl(targetUrl, expected) {
  if (typeof targetUrl !== 'string' || !targetUrl.startsWith(proofBase)) throw new Error('local-ci 状态没有签名证明')
  const parts = targetUrl.slice(proofBase.length).split('/').map(decodeURIComponent)
  if (parts.length !== 6) throw new Error('local-ci 签名证明格式无效')
  const [keyId, scope, runner, issuedAtBase36, expiresAtBase36, signature] = parts
  if (!namePattern.test(keyId) || !scopes.has(scope) || !namePattern.test(runner) || !/^[0-9a-z]+$/.test(issuedAtBase36) || !/^[0-9a-z]+$/.test(expiresAtBase36) || !/^[A-Za-z0-9_-]{86}$/.test(signature)) throw new Error('local-ci 签名证明字段无效')
  const issuedAt = Number.parseInt(issuedAtBase36, 36)
  const expiresAt = Number.parseInt(expiresAtBase36, 36)
  return { ...expected, keyId, scope, runner, issuedAt, expiresAt, signature }
}

export function verifyStatuses({ statuses, repository, sha, tree, registry, now = Math.floor(Date.now() / 1000) }) {
  if (!Array.isArray(statuses)) throw new Error('GitHub status 响应格式无效')
  if (!shaPattern.test(sha) || !shaPattern.test(tree)) throw new Error('提交或代码树 SHA 无效')
  // GitHub's commit-status endpoint returns statuses newest first. The newest
  // local-ci state is authoritative so a rerun can revoke an older success.
  const status = statuses.find(candidate => candidate?.context === 'local-ci')
  if (!status) throw new Error(`拒绝发布：${sha} 没有 local-ci 状态`)
  if (status.state !== 'success') throw new Error(`拒绝发布：最新 local-ci 状态为 ${status.state || 'unknown'}`)
  try {
    const proof = parseTargetUrl(status.target_url, { repository, sha, tree })
    if (!Number.isSafeInteger(proof.issuedAt) || !Number.isSafeInteger(proof.expiresAt) || proof.expiresAt <= proof.issuedAt || proof.expiresAt - proof.issuedAt > maximumLifetimeSeconds) throw new Error('local-ci 证明有效期无效')
    if (proof.issuedAt > now + futureSkewSeconds) throw new Error('local-ci 证明签发时间来自未来')
    if (proof.expiresAt <= now) throw new Error('local-ci 证明已过期')
    const signer = signerFor(registry, proof.keyId)
    assertAllowed(signer, proof)
    const verified = verify(null, Buffer.from(payload(proof)), createPublicKey(signer.publicKey), Buffer.from(proof.signature, 'base64url'))
    if (!verified) throw new Error('local-ci 证明签名无效')
    return proof
  } catch (error) {
    throw new Error(`拒绝发布：最新 local-ci 状态没有可信证明（${error.message}）`)
  }
}

function option(name) {
  const index = process.argv.indexOf(name)
  if (index === -1 || !process.argv[index + 1]) throw new Error(`缺少参数 ${name}`)
  return process.argv[index + 1]
}

function main() {
  const command = process.argv[2]
  const registry = loadSignerRegistry(process.env.LOCAL_CI_TRUSTED_SIGNERS_FILE || '.github/local-ci-trusted-signers.json')
  if (command === 'issue' || command === 'preflight') {
    for (const name of ['LOCAL_CI_RUNNER_ID', 'LOCAL_CI_SIGNER_ID', 'LOCAL_CI_SIGNING_KEY_FILE']) {
      if (!process.env[name]) throw new Error(`缺少签发环境变量 ${name}；请加载现有签发配置后重试。`)
    }
    const issuedAt = Math.floor(Date.now() / 1000)
    const lifetime = Number(process.env.LOCAL_CI_PROOF_TTL_SECONDS || 604800)
    const result = issueAttestation({
      repository: option('--repository'), sha: option('--sha'), tree: option('--tree'), scope: option('--scope'),
      runner: process.env.LOCAL_CI_RUNNER_ID, keyId: process.env.LOCAL_CI_SIGNER_ID,
      issuedAt, expiresAt: issuedAt + lifetime,
      privateKey: readFileSync(process.env.LOCAL_CI_SIGNING_KEY_FILE, 'utf8'), registry,
    })
    process.stdout.write(command === 'preflight' ? 'local-ci 签发环境预检通过（未登记远端状态）。\n' : `${JSON.stringify(result)}\n`)
    return
  }
  if (command === 'verify') {
    const proof = verifyStatuses({
      statuses: readJson(option('--statuses'), 'GitHub status'), repository: option('--repository'),
      sha: option('--sha'), tree: option('--tree'), registry,
    })
    process.stdout.write(`已确认可信本地 CI：SHA ${proof.sha}，范围 ${proof.scope}，签发人 ${proof.keyId}\n`)
    return
  }
  throw new Error('用法: node scripts/local-ci-attestation.mjs preflight|issue|verify ...')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main() } catch (error) { console.error(error.message); process.exitCode = 1 }
}
