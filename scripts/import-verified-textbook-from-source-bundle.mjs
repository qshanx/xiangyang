#!/usr/bin/env node

/**
 * Submit a page-reviewed structured textbook package against a PDF that the
 * server already retains in an immutable curriculum source bundle.  The PDF
 * itself never crosses this connection again.
 *
 * Usage:
 *   XIANGYANG_TEXTBOOK_IMPORT_TOKEN=… node scripts/import-verified-textbook-from-source-bundle.mjs \
 *     --base-url https://xiangyang.rippa.com --knowledge-base-id 63 \
 *     --source-knowledge-base-id 51 --bundle-ref <bundle-ref> --package-dir /absolute/package
 */

import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REQUIRED_FILES = ['import-manifest.json', 'book-package.v2.json', 'question-cards.v2.json']
const MAX_FILE_BYTES = 16 * 1024 * 1024

function usage() {
  return [
    '用法：',
    '  XIANGYANG_TEXTBOOK_IMPORT_TOKEN=… node scripts/import-verified-textbook-from-source-bundle.mjs',
    '    --base-url https://xiangyang.rippa.com --knowledge-base-id <目标知识库ID>',
    '    --bundle-ref <服务器资料包引用> --package-dir <绝对路径>',
    '    [--source-knowledge-base-id <原书所在知识库ID>] [--timeout-ms <毫秒>] [--validate-only]',
    '',
    '令牌只能通过 XIANGYANG_TEXTBOOK_IMPORT_TOKEN 环境变量提供；不接受命令行令牌。',
  ].join('\n')
}

function fail(message) { throw new Error(message) }

function positiveInteger(value, name) {
  if (!/^[1-9]\d*$/.test(String(value || ''))) fail(`${name} 必须是正整数`)
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed)) fail(`${name} 超出安全整数范围`)
  return parsed
}

function parseArguments(argv) {
  if (argv.includes('--help') || argv.includes('-h')) return { help: true }
  const values = new Map()
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--validate-only') {
      if (values.has(argument)) fail('参数不能重复：--validate-only')
      values.set(argument, 'true')
      continue
    }
    if (!['--base-url', '--knowledge-base-id', '--source-knowledge-base-id', '--bundle-ref', '--package-dir', '--timeout-ms'].includes(argument)) fail(`未知参数：${argument}`)
    const value = argv[index + 1]
    if (!value || value.startsWith('--') || values.has(argument)) fail(`参数缺少或重复：${argument}`)
    values.set(argument, value)
    index += 1
  }
  for (const required of ['--base-url', '--knowledge-base-id', '--bundle-ref', '--package-dir']) if (!values.has(required)) fail(`缺少参数：${required}`)
  let baseUrl
  try { baseUrl = new URL(values.get('--base-url')) } catch { fail('--base-url 必须是有效 HTTPS 地址') }
  if (baseUrl.protocol !== 'https:' || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) fail('--base-url 必须是不含凭据、查询参数或片段的 HTTPS 地址')
  const bundleRef = values.get('--bundle-ref').trim()
  if (!bundleRef || bundleRef.length > 200 || /[\\/\s]/.test(bundleRef)) fail('--bundle-ref 格式不合法')
  const timeoutMs = values.has('--timeout-ms') ? positiveInteger(values.get('--timeout-ms'), '--timeout-ms') : 120_000
  if (timeoutMs > 10 * 60_000) fail('--timeout-ms 不能超过 600000')
  return {
    baseUrl: baseUrl.toString().replace(/\/$/, ''),
    knowledgeBaseId: positiveInteger(values.get('--knowledge-base-id'), '--knowledge-base-id'),
    ...(values.has('--source-knowledge-base-id') ? { sourceKnowledgeBaseId: positiveInteger(values.get('--source-knowledge-base-id'), '--source-knowledge-base-id') } : {}),
    bundleRef,
    packageDir: resolve(values.get('--package-dir')),
    timeoutMs,
    validateOnly: values.has('--validate-only'),
  }
}

function sha256(bytes) { return createHash('sha256').update(bytes).digest('hex') }

function requireObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} 必须是 JSON 对象`)
  return value
}

function sourceIdentity(manifest) {
  const source = requireObject(manifest.source, 'manifest.source')
  if (!/^[a-f0-9]{64}$/.test(source.sha256 || '')) fail('manifest.source.sha256 不合法')
  if (!Number.isSafeInteger(source.pageCount) || source.pageCount < 1) fail('manifest.source.pageCount 不合法')
  if (!Number.isSafeInteger(source.grade) || source.grade < 1 || typeof source.subject !== 'string' || !source.subject || typeof source.volume !== 'string' || !source.volume) {
    fail('manifest 缺少教材身份')
  }
  return source
}

export async function readPackage(packageDir) {
  const paths = Object.fromEntries(REQUIRED_FILES.map(file => [file, resolve(packageDir, file)]))
  const loaded = await Promise.all(REQUIRED_FILES.map(async file => {
    const filePath = paths[file]
    const info = await stat(filePath).catch(() => undefined)
    if (!info?.isFile() || info.size < 1) fail(`缺少结构化文件：${file}`)
    if (info.size > MAX_FILE_BYTES) fail(`结构化文件超过 16MB：${file}`)
    const bytes = await readFile(filePath)
    try { return [file, { path: filePath, bytes, value: JSON.parse(bytes.toString('utf8')), sha256: sha256(bytes) }] } catch { fail(`JSON 无法解析：${file}`) }
  }))
  const files = Object.fromEntries(loaded)
  const manifest = requireObject(files['import-manifest.json'].value, 'import-manifest.json')
  const textbook = requireObject(files['book-package.v2.json'].value, 'book-package.v2.json')
  const cards = requireObject(files['question-cards.v2.json'].value, 'question-cards.v2.json')
  const source = sourceIdentity(manifest)
  if (manifest.schemaVersion !== 1 || manifest.review?.status !== 'approved' || !Array.isArray(manifest.pages) || manifest.pages.length !== source.pageCount) {
    fail('import-manifest.json 必须是全页已核对的 schemaVersion=1 清单')
  }
  if (textbook.schemaVersion !== 'xiangyang.textbook-knowledge-package/v2') fail('book-package.v2.json 的 schemaVersion 不受支持')
  if (cards.schemaVersion !== 'xiangyang.textbook-question-cards/v2' || cards.sourceSha256 !== source.sha256 || !Array.isArray(cards.cards)) {
    fail('question-cards.v2.json 与 manifest 来源不一致')
  }
  return { source, files, counts: { pages: source.pageCount, questionCards: cards.cards.length } }
}

function uploadUrl(input) {
  return new URL(`/api/knowledge-admin/${input.knowledgeBaseId}/source-bundles/${encodeURIComponent(input.bundleRef)}/verified-textbook-import`, input.baseUrl)
}

function safeReceipt(input, response) {
  const envelope = response && typeof response === 'object' ? response : {}
  const value = envelope.data && typeof envelope.data === 'object' ? envelope.data : envelope
  return {
    status: typeof value.status === 'string' ? value.status : 'unknown',
    knowledgeBaseId: Number.isSafeInteger(value.knowledgeBaseId) ? value.knowledgeBaseId : input.knowledgeBaseId,
    bundleRef: typeof value.bundleRef === 'string' ? value.bundleRef : input.bundleRef,
    ...(Number.isSafeInteger(value.documentId) ? { documentId: value.documentId } : {}),
    ...(typeof value.versionRef === 'string' ? { versionRef: value.versionRef } : {}),
    ...(typeof value.reused === 'boolean' ? { reused: value.reused } : {}),
  }
}

async function responseError(response) {
  let message = `HTTP ${response.status}`
  try {
    const value = await response.json()
    if (typeof value?.message === 'string' && value.message.trim()) message = `HTTP ${response.status}: ${value.message.trim()}`
    else if (Array.isArray(value?.message) && value.message.every(item => typeof item === 'string')) message = `HTTP ${response.status}: ${value.message.join('；')}`
  } catch { /* Keep the bounded status-only failure. */ }
  return message.slice(0, 1000)
}

export async function importFromSourceBundle(input, { token, fetchImpl = globalThis.fetch } = {}) {
  if (!token?.trim()) fail('缺少 XIANGYANG_TEXTBOOK_IMPORT_TOKEN')
  const pkg = await readPackage(input.packageDir)
  const form = new FormData()
  form.set('manifest', new Blob([pkg.files['import-manifest.json'].bytes], { type: 'application/json' }), 'import-manifest.json')
  form.set('bookPackage', new Blob([pkg.files['book-package.v2.json'].bytes], { type: 'application/json' }), 'book-package.v2.json')
  form.set('questionCards', new Blob([pkg.files['question-cards.v2.json'].bytes], { type: 'application/json' }), 'question-cards.v2.json')
  if (input.sourceKnowledgeBaseId) form.set('sourceKnowledgeBaseId', String(input.sourceKnowledgeBaseId))
  const response = await fetchImpl(uploadUrl(input), {
    method: 'POST', headers: { authorization: `Bearer ${token.trim()}` }, body: form,
    signal: AbortSignal.timeout(input.timeoutMs), redirect: 'error',
  })
  if (!response.ok) fail(await responseError(response))
  let body
  try { body = await response.json() } catch { fail('导入接口未返回 JSON 回执') }
  return { receipt: safeReceipt(input, body), package: { sourceSha256: pkg.source.sha256, fileSha256: Object.fromEntries(Object.entries(pkg.files).map(([name, file]) => [name, file.sha256])), ...pkg.counts } }
}

export async function main(argv = process.argv.slice(2), environment = process.env) {
  const input = parseArguments(argv)
  if (input.help) { process.stdout.write(`${usage()}\n`); return }
  const pkg = await readPackage(input.packageDir)
  const summary = { sourceSha256: pkg.source.sha256, packageDir: input.packageDir, fileSha256: Object.fromEntries(Object.entries(pkg.files).map(([name, file]) => [name, file.sha256])), ...pkg.counts }
  if (input.validateOnly) { process.stdout.write(`${JSON.stringify({ status: 'validated', ...summary })}\n`); return { status: 'validated', ...summary } }
  const result = await importFromSourceBundle(input, { token: environment.XIANGYANG_TEXTBOOK_IMPORT_TOKEN })
  process.stdout.write(`${JSON.stringify(result)}\n`)
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { process.stderr.write(`${error instanceof Error ? error.message : '导入命令失败'}\n`); process.exitCode = 1 })
}
