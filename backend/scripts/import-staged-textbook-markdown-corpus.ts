import 'dotenv/config'

import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { createHash } from 'node:crypto'
import { copyFile, lstat, mkdir, readFile, readdir, realpath, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { DatabaseModule } from '../src/database/database.module'
import { buildMarkdownCorpusCatalog, type MarkdownCorpusEntry } from '../src/knowledge-admin/staged-textbook-markdown-catalog'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import { KnowledgeAdminModule } from '../src/knowledge-admin/knowledge-admin.module'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'
import { EmbeddingService } from '../src/rag/embedding.service'

type Completed = { relativePath: string; kind: string; knowledgeBaseId: number; documentId: number; chunks: number; embeddings: number }
type Blocked = { relativePath: string; reason: string }
type Failed = { relativePath: string; reason: string }
type Report = {
  sourceRoot: string
  storageRoot: string
  manifestPath: string | null
  dryRun: boolean
  completed: Completed[]
  skipped: Array<{ relativePath: string; reason: string }>
  blocked: Blocked[]
  failed: Failed[]
  needsGradeMapping: Array<{ relativePath: string; stageLabel: string | null }>
  currentRelativePath: string | null
}

@Module({ imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }), DatabaseModule, KnowledgeAdminModule] })
class MarkdownCorpusImportCliModule {}

function argument(name: string): string | undefined {
  const values = process.argv.slice(2)
  const prefix = `--${name}=`
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = values.indexOf(`--${name}`)
  const separated = index === -1 ? undefined : values[index + 1]
  return separated && !separated.startsWith('--') ? separated : undefined
}

function sha256(content: Buffer) {
  return createHash('sha256').update(content).digest('hex')
}

async function discoverMarkdown(root: string, current = root): Promise<string[]> {
  const entries = await readdir(current, { withFileTypes: true })
  const paths: string[] = []
  for (const entry of entries) {
    const absolute = join(current, entry.name)
    if (entry.isDirectory()) paths.push(...await discoverMarkdown(root, absolute))
    else if (entry.isFile() && entry.name.endsWith('.md')) paths.push(relative(root, absolute))
  }
  return paths
}

async function sourceFile(root: string, relativePath: string) {
  const candidate = resolve(root, relativePath)
  const relativeToRoot = relative(root, candidate)
  if (!relativeToRoot || relativeToRoot.startsWith('..') || relativeToRoot.includes('/..')) throw new Error(`教材路径越界: ${relativePath}`)
  const metadata = await lstat(candidate)
  if (!metadata.isFile() || metadata.isSymbolicLink()) throw new Error(`教材源文件不可用: ${relativePath}`)
  return candidate
}

async function manifestHashes(manifestPath: string | undefined): Promise<Map<string, string> | null> {
  if (!manifestPath) return null
  const text = await readFile(resolve(manifestPath), 'utf8')
  const hashes = new Map<string, string>()
  for (const line of text.split(/\r?\n/).filter(Boolean)) {
    const match = line.match(/^([a-f0-9]{64})\s+\.?\/?(.+)$/i)
    if (!match) throw new Error(`SHA 清单格式错误: ${line.slice(0, 100)}`)
    const relativePath = match[2].replaceAll('\\', '/').replace(/^\.\//, '')
    if (!relativePath || relativePath.startsWith('../')) throw new Error(`SHA 清单路径越界: ${relativePath}`)
    hashes.set(relativePath, match[1].toLowerCase())
  }
  if (!hashes.size) throw new Error('SHA 清单为空')
  return hashes
}

async function persistReport(reportPath: string | undefined, report: Report) {
  if (!reportPath) return
  const resolved = resolve(reportPath)
  await mkdir(dirname(resolved), { recursive: true })
  await writeFile(resolved, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
}

async function resolveOwner(prisma: any) {
  const existingOwner = await prisma.knowledgeBase.findFirst({ orderBy: { id: 'asc' }, select: { createdById: true } })
  const fallbackOwner = existingOwner ? null : await prisma.user.findFirst({ where: { status: 1 }, orderBy: { id: 'asc' }, select: { id: true } })
  const ownerId = existingOwner?.createdById || fallbackOwner?.id
  if (!ownerId) throw new Error('未找到可用于教材入库的启用账户')
  return ownerId
}

async function resolveKnowledgeBase(prisma: any, admin: KnowledgeAdminService, entry: MarkdownCorpusEntry, ownerId: number) {
  if (!entry.subjectName) throw new Error('SOURCE_SUBJECT_UNRESOLVED')
  const subject = await prisma.subject.findFirst({ where: { name: entry.subjectName, isActive: 1 }, select: { id: true } })
  if (!subject) throw new Error(`SUBJECT_NOT_ACTIVE:${entry.subjectName}`)
  const grade = entry.gradeName
    ? await prisma.grade.findFirst({ where: { name: entry.gradeName, isActive: 1 }, select: { id: true } })
    : null
  const where = { name: entry.knowledgeBaseName, subjectId: subject.id, ...(grade ? { gradeId: grade.id } : { gradeId: null }) }
  let knowledgeBase = await prisma.knowledgeBase.findFirst({ where, orderBy: { id: 'asc' } })
  if (!knowledgeBase) {
    knowledgeBase = await admin.create({
      name: entry.knowledgeBaseName,
      description: `${entry.kind === 'textbook' ? '教材' : entry.kind === 'outline' ? '考试大纲' : '真题'}；来源：${entry.relativePath}；${entry.gradeName ? `年级：${entry.gradeName}` : `学段：${entry.stageLabel ?? '未标注'}（未映射到学生年级）`}。`,
      gradeId: grade?.id,
      subjectId: subject.id,
      isActive: 1,
    }, ownerId)
  }
  return { knowledgeBase, gradeResolved: !entry.gradeName || Boolean(grade) }
}

async function importEntry(input: {
  entry: MarkdownCorpusEntry
  sourceRoot: string
  storageRoot: string
  expectedHashes: Map<string, string> | null
  prisma: any
  admin: KnowledgeAdminService
  importer: DocumentImportService
  embedder: EmbeddingService
  ownerId: number
}): Promise<Completed | { skipped: true; reason: string }> {
  const inputPath = await sourceFile(input.sourceRoot, input.entry.relativePath)
  const source = await readFile(inputPath)
  const sourceHash = sha256(source)
  const expectedHash = input.expectedHashes?.get(input.entry.relativePath)
  if (input.expectedHashes && !expectedHash) throw new Error('SOURCE_NOT_IN_SHA_MANIFEST')
  if (expectedHash && expectedHash !== sourceHash) throw new Error('SOURCE_SHA256_MISMATCH')
  const storedPath = join(input.storageRoot, `${sourceHash}.md`)
  await mkdir(input.storageRoot, { recursive: true })
  try { await stat(storedPath) } catch { await copyFile(inputPath, storedPath) }
  const { knowledgeBase } = await resolveKnowledgeBase(input.prisma, input.admin, input.entry, input.ownerId)
  let document = await input.prisma.knowledgeDocument.findFirst({ where: { knowledgeBaseId: knowledgeBase.id, fileHash: sourceHash }, orderBy: { id: 'asc' } })
  if (!document) {
    document = await input.prisma.knowledgeDocument.create({ data: {
      knowledgeBaseId: knowledgeBase.id, fileName: basename(inputPath), fileType: 'md', fileSizeBytes: source.length,
      filePath: storedPath, fileHash: sourceHash, uploadedById: knowledgeBase.createdById,
    } })
  } else if (document.chunkStatus === 2 && document.totalChunks > 0 && document.qualityStatus !== 3) {
    return { skipped: true, reason: 'UNCHANGED_ACCEPTED_SOURCE' }
  } else {
    document = await input.prisma.knowledgeDocument.update({ where: { id: document.id }, data: { filePath: storedPath, fileSizeBytes: source.length } })
  }
  const parsed = await input.importer.run(document.id, 'automatic')
  if (parsed.chunkStatus !== 2 || parsed.totalChunks < 1 || parsed.qualityStatus === 3) {
    throw new Error(`PARSE_GATE_FAILED:status=${parsed.chunkStatus},chunks=${parsed.totalChunks},quality=${parsed.qualityStatus},reason=${parsed.failureReason ?? 'NONE'}`)
  }
  const target = input.embedder.getTarget()
  let vectorCount = input.embedder.isLexicalMode() ? 0 : await input.prisma.knowledgeEmbedding.count({
    where: { embeddingModel: target.model, dimension: target.dimension, chunk: { documentId: document.id } },
  })
  const embedded = input.embedder.isLexicalMode() || vectorCount === parsed.totalChunks
    ? { created: 0 }
    : await input.embedder.embedDocument(document.id)
  if (!input.embedder.isLexicalMode()) vectorCount = await input.prisma.knowledgeEmbedding.count({
    where: { embeddingModel: target.model, dimension: target.dimension, chunk: { documentId: document.id } },
  })
  if (!input.embedder.isLexicalMode() && vectorCount !== parsed.totalChunks) throw new Error(`EMBEDDING_GATE_FAILED:chunks=${parsed.totalChunks},embeddings=${vectorCount}`)
  await input.admin.update(knowledgeBase.id, { isActive: 1, status: 1 })
  return { relativePath: input.entry.relativePath, kind: input.entry.kind, knowledgeBaseId: knowledgeBase.id, documentId: document.id, chunks: parsed.totalChunks, embeddings: embedded.created }
}

async function main() {
  const sourceRootArg = argument('source-root')
  const storageRootArg = argument('storage-root')
  if (!sourceRootArg || !storageRootArg) throw new Error('必须传入 --source-root=<暂存目录> 与 --storage-root=<持久上传目录>')
  const sourceRoot = await realpath(resolve(sourceRootArg))
  if (!(await stat(sourceRoot)).isDirectory()) throw new Error('source-root 必须是目录')
  const expectedHashes = await manifestHashes(argument('manifest'))
  const catalog = buildMarkdownCorpusCatalog(await discoverMarkdown(sourceRoot))
  const reportPath = argument('report')
  const report: Report = { sourceRoot, storageRoot: resolve(storageRootArg), manifestPath: argument('manifest') ? resolve(argument('manifest')!) : null, dryRun: process.argv.includes('--dry-run'), completed: [], skipped: [], blocked: [], failed: [], needsGradeMapping: [], currentRelativePath: null }
  for (const entry of catalog) if (entry.stageLabel === '高中' || (entry.gradeName && !['三年级', '四年级', '五年级', '七年级', '八年级', '九年级'].includes(entry.gradeName))) report.needsGradeMapping.push({ relativePath: entry.relativePath, stageLabel: entry.stageLabel })
  if (expectedHashes && expectedHashes.size !== catalog.length) {
    report.blocked.push({ relativePath: '$batch', reason: `SHA_MANIFEST_COUNT_MISMATCH:manifest=${expectedHashes.size},markdown=${catalog.length}` })
    await persistReport(reportPath, report)
    process.stdout.write(`${JSON.stringify({ files: catalog.length, completed: 0, skipped: 0, blocked: 1, failed: 0, needsGradeMapping: report.needsGradeMapping.length, dryRun: report.dryRun })}\n`)
    process.exitCode = 1
    return
  }
  if (report.dryRun) report.skipped.push(...catalog.map(entry => ({ relativePath: entry.relativePath, reason: 'DRY_RUN_READY' })))
  else {
    process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER = 'disabled'
    let app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>> | undefined
    try {
      app = await NestFactory.createApplicationContext(MarkdownCorpusImportCliModule, { logger: ['error', 'warn'] })
      const prisma: any = app.get('PRISMA')
      const admin = app.get(KnowledgeAdminService)
      const importer = app.get(DocumentImportService)
      const embedder = app.get(EmbeddingService)
      const ownerId = await resolveOwner(prisma)
      for (const entry of catalog) {
        report.currentRelativePath = entry.relativePath
        await persistReport(reportPath, report)
        if (!entry.subjectName) {
          report.blocked.push({ relativePath: entry.relativePath, reason: 'SOURCE_SUBJECT_UNRESOLVED' })
          await persistReport(reportPath, report)
          continue
        }
        try {
          const result = await importEntry({ entry, sourceRoot, storageRoot: report.storageRoot, expectedHashes, prisma, admin, importer, embedder, ownerId })
          if ('skipped' in result) report.skipped.push({ relativePath: entry.relativePath, reason: result.reason })
          else report.completed.push(result)
        } catch (error) {
          report.failed.push({ relativePath: entry.relativePath, reason: error instanceof Error ? error.message : 'UNKNOWN_ERROR' })
        }
        await persistReport(reportPath, report)
      }
    } catch (error) {
      report.failed.push({ relativePath: report.currentRelativePath ?? '$batch', reason: error instanceof Error ? error.message : 'UNEXPECTED_BATCH_ERROR' })
    } finally {
      if (app) await app.close().catch(error => {
        report.failed.push({ relativePath: report.currentRelativePath ?? '$batch', reason: `APP_CLOSE_FAILED:${error instanceof Error ? error.message : 'UNKNOWN_ERROR'}` })
      })
      report.currentRelativePath = null
    }
  }
  await persistReport(reportPath, report)
  process.stdout.write(`${JSON.stringify({ files: catalog.length, completed: report.completed.length, skipped: report.skipped.length, blocked: report.blocked.length, failed: report.failed.length, needsGradeMapping: report.needsGradeMapping.length, dryRun: report.dryRun })}\n`)
  if (report.failed.length > 0 || report.blocked.length > 0) process.exitCode = 1
}

if (require.main === module) main().catch(error => { process.stderr.write(`${error instanceof Error ? error.message : '教材 Markdown 入库失败'}\n`); process.exitCode = 1 })
