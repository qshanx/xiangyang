import 'dotenv/config'

import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readdir, readFile, stat } from 'node:fs/promises'
import { basename, extname, join, relative, resolve } from 'node:path'
import { DatabaseModule } from '../src/database/database.module'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import { KnowledgeAdminModule } from '../src/knowledge-admin/knowledge-admin.module'
import { KnowledgeAdminService } from '../src/knowledge-admin/knowledge-admin.service'

type PlanFile = { sourcePath: string; relativePath: string; chapterNo: number; storagePath: string; fileName: string; size: number }

@Module({ imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }), DatabaseModule, KnowledgeAdminModule] })
class LessonPlanImportCliModule {}

function argument(name: string): string | undefined {
  const values = process.argv.slice(2)
  const prefix = `--${name}=`
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = values.indexOf(`--${name}`)
  const separated = index === -1 ? undefined : values[index + 1]
  return separated && !separated.startsWith('--') ? separated : undefined
}

function chapterNo(path: string) {
  const maps: Array<[RegExp, number]> = [
    [/一单元\s*观察物体/, 1], [/二单元\s*混合运算/, 2], [/三单元\s*毫米、分米与千米/, 3],
    [/曹冲称象的故事/, 4], [/四单元\s*多位数乘一位数/, 5], [/数字编码/, 6],
    [/五单元\s*线与角/, 7], [/六单元\s*分数的初步认识/, 8], [/七单元\s*复习与关联/, 9],
  ]
  return maps.find(([pattern]) => pattern.test(path))?.[1]
}

async function walk(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true })
  const nested = await Promise.all(entries.map(async entry => {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) return walk(path)
    return entry.isFile() && extname(entry.name).toLowerCase() === '.docx' ? [path] : []
  }))
  return nested.flat()
}

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

async function plans(sourceRoot: string, storageRoot: string): Promise<PlanFile[]> {
  const sourceFiles = await walk(sourceRoot)
  const result: PlanFile[] = []
  for (const sourcePath of sourceFiles) {
    const relativePath = relative(sourceRoot, sourcePath).replace(/\\/g, '/')
    const chapter = chapterNo(relativePath)
    if (!chapter) continue
    const digest = hash(relativePath)
    const storagePath = join(storageRoot, `${digest}.docx`)
    await copyFile(sourcePath, storagePath)
    const source = await stat(sourcePath)
    result.push({
      sourcePath, relativePath, chapterNo: chapter, storagePath,
      fileName: `【第${chapter}章】${basename(sourcePath)}`,
      size: source.size,
    })
  }
  return result.sort((left, right) => left.chapterNo - right.chapterNo || left.relativePath.localeCompare(right.relativePath, 'zh-Hans-CN'))
}

async function main() {
  const knowledgeBaseId = Number(argument('knowledge-base-id'))
  const sourceRoot = resolve(argument('source-root') || '')
  if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !argument('source-root')) {
    throw new Error('必须传入 --knowledge-base-id=<正整数> 与 --source-root=<教案目录>')
  }
  const sourceStats = await stat(sourceRoot)
  if (!sourceStats.isDirectory()) throw new Error('source-root 必须是教案目录')

  // 教案是对教材正文的补充文档，沿用现有稳定的通用文档解析路径。
  process.env.DOCUMENT_VERSIONING_WRITE_CUTOVER = 'disabled'
  const storageRoot = join(process.cwd(), 'uploads', 'curriculum_lesson_plans')
  await mkdir(storageRoot, { recursive: true })
  const files = await plans(sourceRoot, storageRoot)
  if (files.length === 0) throw new Error('没有识别到可按章节归类的 .docx 教案')

  const app = await NestFactory.createApplicationContext(LessonPlanImportCliModule, { logger: ['error', 'warn'] })
  try {
    const service = app.get(KnowledgeAdminService)
    const importer = app.get(DocumentImportService)
    const prisma: any = app.get('PRISMA')
    const knowledgeBase = await prisma.knowledgeBase.findUnique({ where: { id: knowledgeBaseId }, select: { id: true, createdById: true } })
    if (!knowledgeBase) throw new Error('知识库不存在')
    const accepted = await service.uploadDocuments(knowledgeBaseId, files.map(file => ({
      path: file.storagePath, originalname: file.fileName, size: file.size,
    } as Express.Multer.File)), knowledgeBase.createdById)
    const docs = accepted.docs || []
    let processed = 0
    let failed = 0
    const chapterCounts = new Map<number, number>()
    for (const document of docs) {
      const chapter = Number(String(document.fileName || '').match(/^【第(\d+)章】/)?.[1])
      try {
        const result = await importer.run(document.id, 'automatic')
        if (result.chunkStatus === 2) {
          processed += 1
          if (Number.isInteger(chapter)) chapterCounts.set(chapter, (chapterCounts.get(chapter) || 0) + 1)
        } else failed += 1
      } catch {
        failed += 1
      }
    }
    const duplicates = Array.isArray(accepted.duplicates) ? accepted.duplicates.length : 0
    process.stdout.write(`${JSON.stringify({ accepted: docs.length, duplicates, processed, failed, chapters: Object.fromEntries([...chapterCounts.entries()].sort((a, b) => a[0] - b[0])) })}\n`)
    if (failed > 0) process.exitCode = 1
  } finally {
    await app.close()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '教案导入失败'}\n`)
    process.exitCode = 1
  })
}
