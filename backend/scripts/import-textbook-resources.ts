import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, extname, relative, resolve, sep } from 'node:path'

export type TextbookResourceCategory = '教材' | '知识总结' | '单元测试' | '专项练习'

export interface TextbookResource {
  absolutePath: string
  relativePath: string
  fileName: string
  fileHash: string
  sizeBytes: number
  category: TextbookResourceCategory
}

const CATEGORY_PRIORITY: Record<TextbookResourceCategory, number> = {
  教材: 0,
  知识总结: 1,
  单元测试: 2,
  专项练习: 3,
}

async function walkFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true })
  const nested = await Promise.all(entries.map(entry => {
    const path = `${root}${sep}${entry.name}`
    return entry.isDirectory() ? walkFiles(path) : Promise.resolve([path])
  }))
  return nested.flat()
}

function classifyResource(path: string): TextbookResourceCategory {
  const parts = path.split(sep)
  if (parts.includes('知识总结')) return '知识总结'
  if (parts.includes('单元测试')) return '单元测试'
  if (parts.includes('专项练习')) return '专项练习'
  return '教材'
}

async function sha256(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', chunk => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

export async function discoverCanonicalResources(sourceDir: string): Promise<TextbookResource[]> {
  const candidates = (await walkFiles(sourceDir))
    .filter(path => ['.pdf', '.docx'].includes(extname(path).toLowerCase()))
  const byHash = new Map<string, TextbookResource>()

  for (const absolutePath of candidates) {
    const [fileHash, fileStat] = await Promise.all([sha256(absolutePath), stat(absolutePath)])
    const category = classifyResource(absolutePath)
    const resource: TextbookResource = {
      absolutePath,
      relativePath: relative(sourceDir, absolutePath).split(sep).join('/'),
      fileName: basename(absolutePath),
      fileHash,
      sizeBytes: fileStat.size,
      category,
    }
    const current = byHash.get(fileHash)
    if (!current || CATEGORY_PRIORITY[category] < CATEGORY_PRIORITY[current.category]) {
      byHash.set(fileHash, resource)
    }
  }

  return [...byHash.values()].sort((a, b) =>
    CATEGORY_PRIORITY[a.category] - CATEGORY_PRIORITY[b.category]
      || a.relativePath.localeCompare(b.relativePath, 'zh-CN'),
  )
}

export function selectIndexableResources(resources: TextbookResource[]): TextbookResource[] {
  return resources.filter(resource =>
    resource.category === '教材'
      || ((resource.category === '知识总结' || resource.category === '单元测试')
        && resource.fileName.includes('解析版')),
  )
}

interface ApiDocument {
  id: number
  fileName: string
  fileHash: string
  chunkStatus: number
  totalChunks: number
  qualityStatus: number
  failureReason?: string | null
}

interface ImportResult {
  fileName: string
  relativePath: string
  category: TextbookResourceCategory
  status: 'existing' | 'uploaded' | 'failed'
  documentId?: number
  totalChunks?: number
  qualityStatus?: number
  message?: string
}

interface AdminAuditStats {
  documents: number
  chunks: number
  embeddings: number
  outlines: number
  physicalFiles?: number
  eligibleChunks?: number
  compatibleEmbeddings?: number
  targetEmbeddingModel?: string
  targetEmbeddingDimension?: number
  targetEmbeddingReady?: boolean
  [key: string]: unknown
}

function readArgument(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

function hasArgument(name: string): boolean {
  return process.argv.includes(name)
}

function normalizeApiBase(value: string): string {
  return value.replace(/\/+$/, '')
}

export function assertSafeApiBase(apiBase: string, allowInsecureHttp: boolean): void {
  const parsed = new URL(apiBase)
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)
  if (parsed.protocol !== 'https:' && !loopback && !allowInsecureHttp) {
    throw new Error('远程导入必须使用 HTTPS；如果是可信内网调试，请显式加 --allow-insecure-http')
  }
}

export function isTargetVectorAuditReady(stats: Partial<AdminAuditStats>): boolean {
  return stats.targetEmbeddingReady === true
    && Number.isInteger(stats.eligibleChunks)
    && Number(stats.eligibleChunks) > 0
    && stats.compatibleEmbeddings === stats.eligibleChunks
    && typeof stats.targetEmbeddingModel === 'string'
    && stats.targetEmbeddingModel.length > 0
    && Number.isInteger(stats.targetEmbeddingDimension)
    && Number(stats.targetEmbeddingDimension) > 0
}

async function requestData<T>(url: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(url, { ...options, headers })
  const body = await response.text()
  let payload: any
  try {
    payload = body ? JSON.parse(body) : null
  } catch {
    payload = body
  }
  if (!response.ok) {
    const detail = typeof payload === 'string' ? payload : payload?.message || body
    throw new Error(`HTTP ${response.status}: ${String(detail).slice(0, 300)}`)
  }
  return (payload?.data ?? payload) as T
}

async function login(apiBase: string, username: string, password: string): Promise<string> {
  const data = await requestData<{ accessToken: string }>(`${apiBase}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // 管理员账号通常同时拥有多个身份；显式选择管理员，避免生产端拒绝未选角色的登录。
    body: JSON.stringify({ username, password, rememberMe: true, role: process.env.ADMIN_ROLE || 'admin' }),
  })
  if (!data?.accessToken) throw new Error('管理员登录未返回 accessToken')
  return data.accessToken
}

async function listDocuments(apiBase: string, kbId: number, token: string): Promise<ApiDocument[]> {
  return requestData<ApiDocument[]>(`${apiBase}/knowledge-admin/${kbId}/documents`, {}, token)
}

async function getAudit(apiBase: string, kbId: number, token: string): Promise<AdminAuditStats> {
  const audit = await requestData<{ stats: AdminAuditStats }>(
    `${apiBase}/knowledge-admin/${kbId}/delete-preview`,
    {},
    token,
  )
  return audit.stats
}

async function rebuildTargetVectors(apiBase: string, kbId: number, token: string): Promise<void> {
  await requestData(`${apiBase}/knowledge-admin/${kbId}/embed`, { method: 'POST' }, token)
}

async function waitForDocument(
  apiBase: string,
  kbId: number,
  documentId: number,
  token: string,
  timeoutMs: number,
): Promise<ApiDocument> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const documents = await listDocuments(apiBase, kbId, token)
    const document = documents.find(item => item.id === documentId)
    if (!document) throw new Error(`文档 ${documentId} 在上传后消失`)
    if (document.chunkStatus === 3 || document.qualityStatus === 3) {
      throw new Error(document.failureReason || '文档解析或质量检查失败')
    }
    if (document.chunkStatus === 2 && document.qualityStatus > 0) {
      const audit = await getAudit(apiBase, kbId, token)
      if (isTargetVectorAuditReady(audit)) return document
    }
    await new Promise(resolveWait => setTimeout(resolveWait, 2000))
  }
  throw new Error(`等待解析和向量完整性超时（${Math.round(timeoutMs / 60000)} 分钟）`)
}

async function uploadResource(
  apiBase: string,
  kbId: number,
  token: string,
  resource: TextbookResource,
): Promise<ApiDocument> {
  const bytes = await readFile(resource.absolutePath)
  const form = new FormData()
  form.append('files', new Blob([bytes]), resource.fileName)
  const data = await requestData<{ docs: ApiDocument[] }>(`${apiBase}/knowledge-admin/${kbId}/documents`, {
    method: 'POST',
    body: form,
  }, token)
  const document = data.docs?.[0]
  if (!document) throw new Error('上传接口未返回新文档')
  return document
}

async function main(): Promise<void> {
  const sourceDir = readArgument('--source')
  if (!sourceDir) throw new Error('缺少 --source 教材目录')
  const resources = selectIndexableResources(await discoverCanonicalResources(resolve(sourceDir)))
  const categoryCounts = resources.reduce<Record<string, number>>((counts, resource) => {
    counts[resource.category] = (counts[resource.category] || 0) + 1
    return counts
  }, {})
  console.log(JSON.stringify({ sourceDir: resolve(sourceDir), total: resources.length, categoryCounts }, null, 2))
  if (hasArgument('--dry-run')) return

  const apiBase = normalizeApiBase(readArgument('--api-base') || process.env.API_BASE || 'http://127.0.0.1:3001/api')
  assertSafeApiBase(apiBase, hasArgument('--allow-insecure-http'))
  const kbId = Number(readArgument('--kb-id') || process.env.KNOWLEDGE_BASE_ID || '1')
  const username = process.env.ADMIN_USERNAME
  const password = process.env.ADMIN_PASSWORD
  if (!Number.isInteger(kbId) || kbId <= 0) throw new Error('--kb-id 必须是正整数')
  if (!username || !password) throw new Error('缺少 ADMIN_USERNAME 或 ADMIN_PASSWORD 环境变量')

  const token = await login(apiBase, username, password)
  const existingDocuments = await listDocuments(apiBase, kbId, token)
  const existingByHash = new Map(existingDocuments.map(document => [document.fileHash, document]))
  const timeoutMinutes = Number(readArgument('--timeout-minutes') || '30')
  const results: ImportResult[] = []

  if (existingDocuments.length > 0 && !isTargetVectorAuditReady(await getAudit(apiBase, kbId, token))) {
    console.log('检测到旧模型或不完整向量，先按当前目标模型重建整库索引')
    await rebuildTargetVectors(apiBase, kbId, token)
  }

  for (const [index, resource] of resources.entries()) {
    const existing = existingByHash.get(resource.fileHash)
    if (existing) {
      const completed = await waitForDocument(apiBase, kbId, existing.id, token, timeoutMinutes * 60_000)
      results.push({
        fileName: resource.fileName,
        relativePath: resource.relativePath,
        category: resource.category,
        status: 'existing',
        documentId: completed.id,
        totalChunks: completed.totalChunks,
        qualityStatus: completed.qualityStatus,
      })
      console.log(`[${index + 1}/${resources.length}] 已存在：${resource.fileName}`)
      continue
    }

    console.log(`[${index + 1}/${resources.length}] 上传并处理：${resource.fileName}`)
    try {
      const created = await uploadResource(apiBase, kbId, token, resource)
      const completed = await waitForDocument(apiBase, kbId, created.id, token, timeoutMinutes * 60_000)
      existingByHash.set(resource.fileHash, completed)
      results.push({
        fileName: resource.fileName,
        relativePath: resource.relativePath,
        category: resource.category,
        status: 'uploaded',
        documentId: completed.id,
        totalChunks: completed.totalChunks,
        qualityStatus: completed.qualityStatus,
      })
      console.log(`  完成：${completed.totalChunks} 个知识块，质量状态 ${completed.qualityStatus}`)
    } catch (error: any) {
      results.push({
        fileName: resource.fileName,
        relativePath: resource.relativePath,
        category: resource.category,
        status: 'failed',
        message: error?.message || String(error),
      })
      throw error
    }
  }

  const finalDocuments = await listDocuments(apiBase, kbId, token)
  let auditStats = await getAudit(apiBase, kbId, token)
  if (!isTargetVectorAuditReady(auditStats)) {
    console.log('最终审计发现目标向量未就绪，执行一次整库重建')
    await rebuildTargetVectors(apiBase, kbId, token)
    auditStats = await getAudit(apiBase, kbId, token)
  }
  const { physicalFiles: physicalFileSamples, ...auditedCounts } = auditStats
  const report = {
    generatedAt: new Date().toISOString(),
    apiBase,
    knowledgeBaseId: kbId,
    sourceDir: resolve(sourceDir),
    selectedResources: resources.length,
    results,
    finalDocuments: finalDocuments.length,
    audit: {
      ...auditedCounts,
      physicalFileSamples,
      documentFileRecords: finalDocuments.length,
    },
    vectorIntegrity: isTargetVectorAuditReady(auditStats),
  }
  const reportPath = resolve(readArgument('--report') || '../docs/教材批量导入报告.json')
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  console.log(`导入报告：${reportPath}`)
  if (!report.vectorIntegrity) throw new Error('最终审计失败：chunks 与 embeddings 数量不一致')
}

if (require.main === module) {
  main().catch(error => {
    console.error(`导入失败：${error?.message || error}`)
    process.exitCode = 1
  })
}
