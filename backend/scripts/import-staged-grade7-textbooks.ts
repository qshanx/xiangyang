import 'dotenv/config'

import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { createHash } from 'node:crypto'
import { copyFile, lstat, mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { basename, join, relative, resolve } from 'node:path'
import { DatabaseModule } from '../src/database/database.module'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import { KnowledgeAdminModule } from '../src/knowledge-admin/knowledge-admin.module'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'
import { EmbeddingService } from '../src/rag/embedding.service'

type TextbookTarget = {
  relativePath: string
  knowledgeBaseName: string
  subjectName: string
}

type ImportReport = {
  sourceRoot: string
  storageRoot: string
  completed: Array<{ knowledgeBaseId: number; knowledgeBaseName: string; documentId: number; chunks: number; embeddings: number }>
  failed: Array<{ knowledgeBaseName: string; reason: string }>
}

const TARGETS: TextbookTarget[] = [
  { relativePath: '语文/【教材】七年级上册语文人教统编版（五·四学制）.md', knowledgeBaseName: '【教材】七年级上册语文人教统编版（五·四学制）', subjectName: '语文' },
  { relativePath: '语文/【教材】七年级下册语文人教统编版（五·四学制）.md', knowledgeBaseName: '【教材】七年级下册语文人教统编版（五·四学制）', subjectName: '语文' },
  { relativePath: '数学/【教材】七年级上册数学鲁教版（五·四学制）(OCR).md', knowledgeBaseName: '【教材】七年级上册数学鲁教版（五·四学制）', subjectName: '数学' },
  { relativePath: '数学/【教材】七年级下册数学鲁教版（五·四学制）.md', knowledgeBaseName: '【教材】七年级下册数学鲁教版（五·四学制）', subjectName: '数学' },
  { relativePath: '英语/【教材】七年级上册英语鲁教版（五·四学制）.md', knowledgeBaseName: '【教材】七年级上册英语鲁教版（五·四学制）', subjectName: '英语' },
  { relativePath: '英语/【教材】七年级下册英语鲁教版（五·四学制）.md', knowledgeBaseName: '【教材】七年级下册英语鲁教版（五·四学制）', subjectName: '英语' },
  { relativePath: '地理/【教材】七年级上册地理鲁教版（五·四学制）.md', knowledgeBaseName: '【教材】七年级上册地理鲁教版（五·四学制）', subjectName: '地理' },
  { relativePath: '地理/【教材】七年级下册地理鲁教版（五·四学制）.md', knowledgeBaseName: '【教材】七年级下册地理鲁教版（五·四学制）', subjectName: '地理' },
  { relativePath: '生物/【教材】七年级上册生物鲁教版（五·四学制）.md', knowledgeBaseName: '【教材】七年级上册生物鲁教版（五·四学制）', subjectName: '生物' },
  { relativePath: '生物/【教材】七年级下册生物鲁教版（五·四学制）.md', knowledgeBaseName: '【教材】七年级下册生物鲁教版（五·四学制）', subjectName: '生物' },
]

@Module({ imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }), DatabaseModule, KnowledgeAdminModule] })
class Grade7TextbookImportCliModule {}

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

async function sourceFile(root: string, relativePath: string) {
  const candidate = resolve(root, relativePath)
  const relativeToRoot = relative(root, candidate)
  if (!relativeToRoot || relativeToRoot.startsWith('..') || relativeToRoot.includes('/..')) {
    throw new Error(`教材路径越界: ${relativePath}`)
  }
  const metadata = await lstat(candidate)
  if (!metadata.isFile() || metadata.isSymbolicLink()) throw new Error(`教材源文件不可用: ${relativePath}`)
  return candidate
}

async function main() {
  const sourceRootArg = argument('source-root')
  const storageRootArg = argument('storage-root')
  if (!sourceRootArg || !storageRootArg) {
    throw new Error('必须传入 --source-root=<暂存教材目录> 与 --storage-root=<持久上传目录>')
  }
  const sourceRoot = await realpath(resolve(sourceRootArg))
  if (!(await stat(sourceRoot)).isDirectory()) throw new Error('source-root 必须是教材目录')
  const storageRoot = resolve(storageRootArg)
  const report: ImportReport = { sourceRoot, storageRoot, completed: [], failed: [] }

  // This controlled batch must retain the legacy parser path until every book
  // has been re-validated by the newer versioned pipeline.
  process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER = 'disabled'
  await mkdir(storageRoot, { recursive: true })
  const app = await NestFactory.createApplicationContext(Grade7TextbookImportCliModule, { logger: ['error', 'warn'] })
  try {
    const prisma: any = app.get('PRISMA')
    const knowledgeAdmin = app.get(KnowledgeAdminService)
    const importer = app.get(DocumentImportService)
    const embedder = app.get(EmbeddingService)
    const grade = await prisma.grade.findFirst({ where: { name: '七年级', isActive: 1 }, select: { id: true } })
    if (!grade) throw new Error('未找到启用的“七年级”年级配置')
    const existingOwner = await prisma.knowledgeBase.findFirst({ orderBy: { id: 'asc' }, select: { createdById: true } })
    const fallbackOwner = existingOwner ? null : await prisma.user.findFirst({ where: { status: 1 }, orderBy: { id: 'asc' }, select: { id: true } })
    const ownerId = existingOwner?.createdById || fallbackOwner?.id
    if (!ownerId) throw new Error('未找到可用于教材入库的启用账户')

    for (const target of TARGETS) {
      try {
        const subject = await prisma.subject.findFirst({ where: { name: target.subjectName, isActive: 1 }, select: { id: true } })
        if (!subject) throw new Error(`未找到启用的学科配置: ${target.subjectName}`)
        const inputPath = await sourceFile(sourceRoot, target.relativePath)
        const source = await readFile(inputPath)
        const sourceHash = sha256(source)
        const storedPath = join(storageRoot, `${sourceHash}.md`)
        try { await stat(storedPath) } catch { await copyFile(inputPath, storedPath) }

        let knowledgeBase = await prisma.knowledgeBase.findFirst({
          where: { name: target.knowledgeBaseName, gradeId: grade.id, subjectId: subject.id },
          orderBy: { id: 'asc' },
        })
        if (!knowledgeBase) {
          knowledgeBase = await knowledgeAdmin.create({
            name: target.knowledgeBaseName,
            description: `七年级${target.subjectName}教材；来源：${basename(inputPath)}；上下册独立入库。`,
            gradeId: grade.id,
            subjectId: subject.id,
            isActive: 1,
          }, ownerId)
        }

        let document = await prisma.knowledgeDocument.findFirst({
          where: { knowledgeBaseId: knowledgeBase.id, fileHash: sourceHash },
          orderBy: { id: 'asc' },
        })
        if (!document) {
          document = await prisma.knowledgeDocument.create({
            data: {
              knowledgeBaseId: knowledgeBase.id,
              fileName: basename(inputPath),
              fileType: 'md',
              fileSizeBytes: source.length,
              filePath: storedPath,
              fileHash: sourceHash,
              uploadedById: knowledgeBase.createdById,
            },
          })
        } else {
          try { await stat(document.filePath) } catch {
            document = await prisma.knowledgeDocument.update({
              where: { id: document.id },
              data: { filePath: storedPath, fileSizeBytes: source.length },
            })
          }
        }

        const parsed = document.chunkStatus === 2 && document.totalChunks > 0 && document.qualityStatus !== 3
          ? document
          : await importer.run(document.id, 'automatic')
        if (parsed.chunkStatus !== 2 || parsed.totalChunks < 1 || parsed.qualityStatus === 3) {
          throw new Error(`解析质量门禁未通过: status=${parsed.chunkStatus}, chunks=${parsed.totalChunks}, quality=${parsed.qualityStatus}`)
        }
        const targetEmbedding = embedder.getTarget()
        let vectorCount = embedder.isLexicalMode() ? 0 : await prisma.knowledgeEmbedding.count({
          where: { embeddingModel: targetEmbedding.model, dimension: targetEmbedding.dimension, chunk: { documentId: document.id } },
        })
        const embedded = embedder.isLexicalMode() || vectorCount === parsed.totalChunks
          ? { total: parsed.totalChunks, created: 0 }
          : await embedder.embedDocument(document.id)
        if (!embedder.isLexicalMode()) vectorCount = await prisma.knowledgeEmbedding.count({
          where: { embeddingModel: targetEmbedding.model, dimension: targetEmbedding.dimension, chunk: { documentId: document.id } },
        })
        if (!embedder.isLexicalMode() && vectorCount !== parsed.totalChunks) {
          throw new Error(`向量完整性校验失败: chunks=${parsed.totalChunks}, embeddings=${vectorCount}`)
        }
        await knowledgeAdmin.update(knowledgeBase.id, { isActive: 1, status: 1 })
        report.completed.push({ knowledgeBaseId: knowledgeBase.id, knowledgeBaseName: target.knowledgeBaseName, documentId: document.id, chunks: parsed.totalChunks, embeddings: embedded.created })
      } catch (error) {
        report.failed.push({ knowledgeBaseName: target.knowledgeBaseName, reason: error instanceof Error ? error.message : 'UNKNOWN_ERROR' })
      }
    }
  } finally {
    await app.close()
  }

  const reportPath = argument('report')
  if (reportPath) await writeFile(resolve(reportPath), `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  process.stdout.write(`${JSON.stringify(report)}\n`)
  if (report.failed.length > 0) process.exitCode = 1
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '教材入库失败'}\n`)
    process.exitCode = 1
  })
}
