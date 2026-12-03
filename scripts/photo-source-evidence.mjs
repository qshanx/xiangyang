import { execFileSync } from 'node:child_process'
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { assertAllowed, validateSignerRegistry } from './local-ci-attestation.mjs'

const policyPath = '.github/photo-acceptance-sources.json'
const signersPath = '.github/local-ci-trusted-signers.json'
const sourceProofVersion = 'xiangyang-photo-source/v1'
const ttlSeconds = 7 * 24 * 60 * 60
const shaPattern = /^[a-f0-9]{40}$/
const digestPattern = /^[a-f0-9]{64}$/
const mimeTypes = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

const photoSourcePaths = [
  /^backend\/src\/student\/(?:photo-study|question-coaching)\//,
  /^backend\/src\/student\/(?:student-wrong-question-ai-analysis\.service|wrong-question-ai-errors)\.ts$/,
  /^backend\/src\/learning-core\/correction\//,
  /^frontend\/src\/api\/photo-study\.ts$/,
  /^frontend\/src\/views\/student\/(?:PhotoStudy|PhotoSessionCoach|WrongBook|WrongQuestionCoach)[^/]*\.vue$/,
  /^frontend\/src\/views\/student\/(?:photo-study|wrong-book)\//,
  /^frontend\/src\/modules\/(?:photo-study|photo-upload-image|wrong-book|wrong-question-learning-session)(?:[-.]|\/)/,
  /^frontend\/src\/(?:components\/student|views\/student\/components)\/(?:Photo|WrongQuestionSourceImage)[^/]*\.vue$/,
]

export function requiresPhotoSource(file) {
  return !file.endsWith('/README.md') && photoSourcePaths.some(pattern => pattern.test(file))
}

function readFromMain(path) {
  return JSON.parse(execFileSync('git', ['show', `origin/main:${path}`], { encoding: 'utf8' }))
}

function checkSource(policy, caseId, imageSha256) {
  if (typeof caseId !== 'string' || !Object.hasOwn(policy.sources ?? {}, caseId)) {
    throw new Error('题图用例未登记为用户原图')
  }
  if (!digestPattern.test(imageSha256) || policy.sources[caseId] !== imageSha256) {
    throw new Error(`实际上传文件的 SHA-256 与登记原图不一致（${caseId}）`)
  }
}

function payload({ repository, head, caseId, imageSha256, uploadedPageId, runner, keyId, issuedAt, expiresAt }) {
  return JSON.stringify({ version: sourceProofVersion, repository, head, caseId, imageSha256, uploadedPageId, runner, keyId, issuedAt, expiresAt })
}

function checkProof(proof, registry, now) {
  if (!shaPattern.test(proof.head) ||
      !Number.isSafeInteger(proof.issuedAt) || !Number.isSafeInteger(proof.expiresAt) ||
      proof.issuedAt > now + 300 || proof.expiresAt <= now ||
      proof.expiresAt <= proof.issuedAt || proof.expiresAt - proof.issuedAt > ttlSeconds) {
    throw new Error('原图验收回执版本或有效期无效')
  }
  const signer = registry.signers.find(candidate => candidate.id === proof.keyId)
  // This receipt is issued by the existing trusted partial-CI runners. Its payload
  // has a separate domain and is never accepted as a local-ci result.
  assertAllowed(signer, { ...proof, scope: 'partial' })
  return createPublicKey(signer.publicKey)
}

export function verifyPhotoSource(proof, { repository, head }, now = Math.floor(Date.now() / 1000)) {
  if (proof?.version !== sourceProofVersion || proof.repository !== repository || proof.head !== head) {
    throw new Error('缺少当前 PR head 的原图验收回执')
  }
  checkSource(readFromMain(policyPath), proof.caseId, proof.imageSha256)
  if (typeof proof.uploadedPageId !== 'string' || !proof.uploadedPageId) throw new Error('原图验收回执缺少成功上传页')
  const publicKey = checkProof(proof, validateSignerRegistry(readFromMain(signersPath)), now)
  if (!/^[A-Za-z0-9_-]{86}$/.test(proof.signature ?? '') ||
      !verify(null, Buffer.from(payload(proof)), publicKey, Buffer.from(proof.signature, 'base64url'))) {
    throw new Error('原图验收回执签名无效')
  }
}

// The verification driver calls this in place of setInputFiles. The verified
// buffer is the same buffer handed to the browser, even if the file later changes.
export async function uploadRegisteredPhoto(page, input, { imagePath, caseId, repository, head }) {
  const mediaType = mimeTypes[extname(imagePath).toLowerCase()]
  if (!mediaType) throw new Error('原图验收仅接受已登记的 JPG、PNG 或 WebP 图片')
  const policy = readFromMain(policyPath)
  const buffer = readFileSync(imagePath)
  const imageSha256 = createHash('sha256').update(buffer).digest('hex')
  const chosenCase = caseId ?? policy.defaultCase
  checkSource(policy, chosenCase, imageSha256)

  const runner = process.env.LOCAL_CI_RUNNER_ID
  const keyId = process.env.LOCAL_CI_SIGNER_ID
  const signingKeyPath = process.env.LOCAL_CI_SIGNING_KEY_FILE
  if (!runner || !keyId || !signingKeyPath) throw new Error('缺少原图验收使用的本机 CI 签发配置')
  const registry = validateSignerRegistry(readFromMain(signersPath))
  const signer = registry.signers.find(candidate => candidate.id === keyId)
  if (!signer) throw new Error('原图验收签发人未在主干登记')
  const issuedAt = Math.floor(Date.now() / 1000)
  const expiresAt = Math.min(issuedAt + ttlSeconds, Math.floor(Date.parse(signer.notAfter) / 1000))
  const proof = { version: sourceProofVersion, repository, head, caseId: chosenCase, imageSha256,
    runner, keyId, issuedAt, expiresAt }
  const publicKey = checkProof(proof, registry, issuedAt)
  const privateKey = createPrivateKey(readFileSync(signingKeyPath))
  if (privateKey.asymmetricKeyType !== 'ed25519' ||
      !createPublicKey(privateKey).export({ format: 'der', type: 'spki' }).equals(publicKey.export({ format: 'der', type: 'spki' }))) {
    throw new Error('原图验收签发配置与主干登记公钥不匹配')
  }

  const origin = new URL(page.url()).origin
  const [response] = await Promise.all([
    page.waitForResponse(reply => {
      const url = new URL(reply.url())
      return url.origin === origin && reply.request().method() === 'POST' &&
        /^\/api\/student\/photo-study\/batches\/[^/]+\/pages$/.test(url.pathname)
    }, { timeout: 30_000 }),
    input.setInputFiles({ name: basename(imagePath), mimeType: mediaType, buffer }),
  ])
  if (!response.ok()) throw new Error('题图上传未成功，不能生成来源回执')
  const upload = await response.json()
  const uploadedPageId = upload?.data?.uploadedPageId
  if (typeof uploadedPageId !== 'string' || !uploadedPageId) throw new Error('业务回执缺少上传页，不能生成来源回执')
  proof.uploadedPageId = uploadedPageId
  return { ...proof, signature: sign(null, Buffer.from(payload(proof)), privateKey).toString('base64url') }
}
