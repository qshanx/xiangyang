// A bounded, signed file bundle. No tar extraction, links, modes or arbitrary paths.
import { createHash, createPrivateKey, sign, verify } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync, gunzipSync } from 'node:zlib'
import releaseVersion from '../deploy/scripts/release-version.cjs'
import { loadSignerRegistry, verifyStatuses } from './local-ci-attestation.mjs'

export const limits = { compressed: 128 * 1024 * 1024, expanded: 256 * 1024 * 1024, files: 10000 }
export const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const domain = 'xiangyang-release-artifact/v1\0'
const components = { domestic: ['backend', 'frontend'], 'domestic-frontend': ['frontend'] }
const shaPattern = /^[0-9a-f]{40}$/
const hashPattern = /^[0-9a-f]{64}$/
const nowSeconds = () => Math.floor(Date.now() / 1000)
const signingBytes = manifest => Buffer.from(domain + JSON.stringify(manifest))

function allowedPath(path, target) {
  if (typeof path !== 'string' || path.length > 240 || !/^[A-Za-z0-9_/@+.-]+$/.test(path)) return false
  const [component, dist, ...parts] = path.split('/')
  return components[target]?.includes(component) && dist === 'dist' && parts.length > 0
    && parts.every(part => part && !part.startsWith('.') && !['node_modules', 'uploads'].includes(part))
    && !/\.(?:node|pem|key|dump|sql)$/i.test(path)
}

export function validateBundle(bundle, { repository, sha, tree, target, surface = 'false', registry, now = nowSeconds() }) {
  const { manifest: m, signature, contents } = bundle
  if (!components[target] || !shaPattern.test(sha) || !shaPattern.test(tree)) throw Error('发布目标或版本无效')
  if (m?.version !== 1 || m.repository !== repository || m.sha !== sha || m.tree !== tree || m.target !== target) throw Error('构建包仓库、版本或目标不匹配')
  if (m.appOnly !== undefined && (m.appOnly !== true || target !== 'domestic')) throw Error('构建包发布模式无效')
  if (m.frontendStyleOnly !== undefined && (m.frontendStyleOnly !== true || target !== 'domestic-frontend')) throw Error('前端样式发布模式无效')
  if (!['true', 'false'].includes(surface) || JSON.stringify(m.buildEnv) !== JSON.stringify({ VITE_AI_LEARNING_ROUND_SURFACE: surface })) throw Error('构建参数与服务器不匹配')
  if (!/^v22\./.test(m.node || '') || Number(process.versions.node.split('.')[0]) < 22) throw Error('发布构建要求 Node 22，接收端要求 Node 22 或更新版本')
  if (!Number.isSafeInteger(m.issuedAt) || !Number.isSafeInteger(m.expiresAt) || m.issuedAt > now + 300 || m.expiresAt <= now || m.expiresAt <= m.issuedAt || m.expiresAt - m.issuedAt > 7 * 86400) throw Error('构建包已过期或有效期无效')
  const signer = registry.signers.find(item => item.id === m.keyId)
  if (!signer?.repositories.includes(repository) || !signer.releaseTargets?.includes(target) || !signer.runners.includes(m.runner)
    || m.issuedAt < Date.parse(signer.notBefore) / 1000 || m.expiresAt > Date.parse(signer.notAfter) / 1000) throw Error('签发人无权签署该发布产物')
  if (!/^[A-Za-z0-9_-]{86}$/.test(signature || '') || !verify(null, signingBytes(m), signer.publicKey, Buffer.from(signature, 'base64url'))) throw Error('构建包签名无效')
  verifyStatuses({ statuses: [m.ciStatus], repository, sha, tree, registry, now })
  if (!Array.isArray(m.files) || !m.files.length || m.files.length > limits.files || !Array.isArray(contents) || contents.length !== m.files.length) throw Error('构建包文件清单无效')
  const names = new Set()
  let total = 0
  const files = m.files.map((file, index) => {
    if (!allowedPath(file.path, target) || names.has(file.path.toLowerCase())) throw Error('构建包含非法或重复路径')
    names.add(file.path.toLowerCase())
    if (!Number.isSafeInteger(file.size) || file.size < 0 || !hashPattern.test(file.sha256)) throw Error('构建包文件摘要无效')
    total += file.size
    if (total > limits.expanded || typeof contents[index] !== 'string') throw Error('构建包超过大小限制')
    const bytes = Buffer.from(contents[index], 'base64')
    if (bytes.toString('base64') !== contents[index] || bytes.length !== file.size || digest(bytes) !== file.sha256) throw Error('构建包文件完整性校验失败')
    return { path: file.path, bytes }
  })
  for (const component of components[target]) {
    const entry = `${component}/dist/${component === 'backend' ? 'main.js' : 'index.html'}`
    if (!files.some(file => file.path === entry && file.bytes.length)) throw Error(`构建包缺少 ${entry}`)
  }
  // Reject file/directory collisions before writing any file.
  for (const file of files) {
    let parent = dirname(file.path)
    while (parent !== '.') {
      if (names.has(parent.toLowerCase())) throw Error('构建包路径冲突')
      parent = dirname(parent)
    }
  }
  return files
}

export function packBundle({ root, repository, sha, tree, target, surface = 'false', appOnly = false, frontendStyleOnly = false, keyId, runner, privateKey, registry, statuses, now = nowSeconds() }) {
  if (!components[target] || typeof appOnly !== 'boolean' || (appOnly && target !== 'domestic') || typeof frontendStyleOnly !== 'boolean' || (frontendStyleOnly && target !== 'domestic-frontend')) throw Error('不支持的发布目标或模式')
  const ciProof = verifyStatuses({ statuses, repository, sha, tree, registry, now })
  const status = statuses.find(item => item?.context === 'local-ci')
  const ciStatus = { context: status.context, state: status.state, target_url: status.target_url }
  const files = [], contents = []
  let total = 0
  function visit(path) {
    const info = lstatSync(join(root, path))
    if (info.isSymbolicLink() || (!info.isDirectory() && !info.isFile())) throw Error('构建产物不能包含链接或特殊文件')
    if (info.isDirectory()) {
      for (const name of readdirSync(join(root, path)).sort()) visit(`${path}/${name}`)
      return
    }
    if (!allowedPath(path, target) || files.length >= limits.files) throw Error('构建产物含非法路径或文件过多')
    total += info.size
    if (total > limits.expanded / 2) throw Error('构建产物超过大小限制')
    const bytes = readFileSync(join(root, path))
    files.push({ path, size: bytes.length, sha256: digest(bytes) })
    contents.push(bytes.toString('base64'))
  }
  for (const component of components[target]) visit(`${component}/dist`)
  const manifest = { version: 1, repository, sha, tree, target, ...(appOnly ? { appOnly: true } : {}), ...(frontendStyleOnly ? { frontendStyleOnly: true } : {}), buildEnv: { VITE_AI_LEARNING_ROUND_SURFACE: surface }, node: process.version, platform: process.platform, arch: process.arch, keyId, runner, issuedAt: now, expiresAt: Math.min(now + 7 * 86400, ciProof.expiresAt), ciStatus, files }
  const key = createPrivateKey(privateKey)
  if (key.asymmetricKeyType !== 'ed25519') throw Error('发布私钥必须使用 Ed25519')
  const bundle = { manifest, signature: sign(null, signingBytes(manifest), key).toString('base64url'), contents }
  validateBundle(bundle, { repository, sha, tree, target, surface, registry, now })
  const json = Buffer.from(JSON.stringify(bundle))
  if (json.length > limits.expanded) throw Error('构建包超过大小限制')
  const bytes = gzipSync(json)
  if (bytes.length > limits.compressed) throw Error('压缩构建包超过大小限制')
  return bytes
}

export function decodeBundle(bytes, expected) {
  if (bytes.length > limits.compressed) throw Error('压缩构建包超过大小限制')
  const bundle = JSON.parse(gunzipSync(bytes, { maxOutputLength: limits.expanded }))
  return { manifest: bundle.manifest, files: validateBundle(bundle, expected) }
}

export function extractBundle(bytes, directory, expected) {
  const { files, manifest } = decodeBundle(bytes, expected)
  // Destination must be an owned source archive with no existing dist trees.
  for (const component of components[expected.target]) {
    const parent = join(directory, component)
    if (!lstatSync(parent).isDirectory() || lstatSync(parent).isSymbolicLink() || lstatSync(join(parent, 'dist'), { throwIfNoEntry: false })) throw Error('产物目标不是空的发布目录')
  }
  for (const file of files) {
    const path = join(directory, file.path)
    mkdirSync(dirname(path), { recursive: true, mode: 0o755 })
    writeFileSync(path, file.bytes, { flag: 'wx', mode: 0o644 })
  }
  return manifest
}

export async function receiveBundle(stream, expectedDigest, output) {
  if (!hashPattern.test(expectedDigest)) throw Error('非法构建包摘要')
  const chunks = []
  let size = 0
  const timer = setTimeout(() => stream.destroy(Error('构建包接收超时')), 300000)
  try {
    for await (const chunk of stream) {
      size += chunk.length
      if (size > limits.compressed) throw Error('上传构建包超过大小限制')
      chunks.push(chunk)
    }
    const bytes = Buffer.concat(chunks)
    if (digest(bytes) !== expectedDigest) throw Error('上传构建包摘要不匹配')
    writeFileSync(output, bytes, { flag: 'wx', mode: 0o600 })
  } finally { clearTimeout(timer) }
}

async function main() {
  const [command, ...args] = process.argv.slice(2)
  if (command === 'receive' && args.length === 2) return receiveBundle(process.stdin, args[0], args[1])
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const registry = loadSignerRegistry(join(root, '.github/local-ci-trusted-signers.json'))
  if (command === 'verify' && args.length === 4) {
    const [file, sha, target, expectedDigest] = args
    if (!shaPattern.test(sha) || !hashPattern.test(expectedDigest)) throw Error('非法构建包版本或摘要')
    const info = lstatSync(file)
    if (!info.isFile() || info.size > limits.compressed) throw Error('构建包不是普通文件或超过大小限制')
    const bytes = readFileSync(file)
    if (digest(bytes) !== expectedDigest) throw Error('本地构建包摘要不匹配')
    const tree = execFileSync('git', ['rev-parse', `${sha}^{tree}`], { cwd: root, encoding: 'utf8' }).trim()
    const { files, manifest } = decodeBundle(bytes, { repository: 'qshanx/xiangyang', sha, tree, target, registry, surface: process.env.VITE_AI_LEARNING_ROUND_SURFACE || 'false' })
    if (process.env.XIANGYANG_REQUIRE_FRONTEND_STYLE_ONLY === '1' && !manifest.frontendStyleOnly) {
      throw Error('自动发布必须使用带签名样式分流标记的前端包')
    }
    const frontend = new Map(files.filter(file => file.path.startsWith('frontend/dist/')).map(file => [file.path.slice('frontend/dist'.length), file.bytes]))
    for (const asset of releaseVersion.frontendFiles(frontend.get('/index.html'))) {
      if (!frontend.get(asset)?.length) throw Error(`构建包缺少前端入口资源：${asset}`)
    }
    return
  }
  if (command === 'extract' && (args.length === 4 || (args.length === 5 && args[4] === '--print-mode'))) {
    const [file, sha, target, directory, printMode] = args
    if (lstatSync(file).size > limits.compressed) throw Error('压缩构建包超过大小限制')
    const tree = execFileSync('git', ['rev-parse', `${sha}^{tree}`], { cwd: root, encoding: 'utf8' }).trim()
    const manifest = extractBundle(readFileSync(file), directory, { repository: 'qshanx/xiangyang', sha, tree, target, registry, surface: process.env.VITE_AI_LEARNING_ROUND_SURFACE || 'false' })
    console.log(printMode ? (manifest.appOnly ? 'app-only' : manifest.frontendStyleOnly ? 'frontend-style-only' : 'standard') : `使用已验签的本地构建产物：${target} ${sha}；服务器跳过编译`)
    return
  }
  if (command === 'pack' && args.length === 5) {
    const [source, sha, target, output, statusesFile] = args
    if (!shaPattern.test(sha)) throw Error('非法 Git SHA')
    const git = (...values) => execFileSync('git', values, { cwd: source, encoding: 'utf8' }).trim()
    if (git('rev-parse', 'HEAD') !== sha || git('status', '--porcelain', '--untracked-files=normal')) throw Error('只能打包干净的精确提交')
    const appOnly = process.env.XIANGYANG_RELEASE_APP_ONLY ?? '0'
    if (!['0', '1'].includes(appOnly)) throw Error('XIANGYANG_RELEASE_APP_ONLY 只能为 0 或 1')
    const bytes = packBundle({ root: source, appOnly: appOnly === '1', frontendStyleOnly: process.env.XIANGYANG_RELEASE_FRONTEND_STYLE_ONLY === '1', repository: 'qshanx/xiangyang', sha, tree: git('rev-parse', 'HEAD^{tree}'), target, registry, statuses: JSON.parse(readFileSync(statusesFile, 'utf8')),
      surface: process.env.VITE_AI_LEARNING_ROUND_SURFACE || 'false', keyId: process.env.LOCAL_CI_SIGNER_ID, runner: process.env.LOCAL_CI_RUNNER_ID,
      privateKey: readFileSync(process.env.LOCAL_CI_SIGNING_KEY_FILE || '', 'utf8') })
    writeFileSync(output, bytes, { flag: 'wx', mode: 0o600 })
    console.log(digest(bytes))
    return
  }
  throw Error('用法: release-artifact.mjs pack 源码目录 SHA 目标 输出 CI状态文件 | verify 文件 SHA 目标 SHA256 | receive SHA256 输出 | extract 文件 SHA 目标 发布目录')
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1 })
}
