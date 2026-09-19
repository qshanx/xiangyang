import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, join, relative, resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { buildMarkdownCorpusCatalog } from '../src/knowledge-admin/staged-textbook-markdown-catalog'
import { StagedTextbookCourseBootstrap } from '../src/courses-admin/staged-textbook-course-bootstrap'

type Report = {
  sourceRoot: string
  storageRoot: string
  published: Array<Record<string, unknown>>
  skipped: Array<{ relativePath: string; reason: string }>
  failed: Array<{ relativePath: string; reason: string }>
}

async function assertStudentCourseReady(prisma: PrismaClient, knowledgeBaseId: number) {
  const course = await prisma.course.findFirst({
    where: { defaultKnowledgeBaseId: knowledgeBaseId, status: 1 },
    select: {
      id: true,
      chapters: { select: { id: true, parentId: true, type: true }, orderBy: { sortOrder: 'asc' } },
    },
  })
  const units = course?.chapters.filter(chapter => chapter.parentId === null && chapter.type === 'unit') ?? []
  const lessons = course?.chapters.filter(chapter => chapter.parentId !== null && chapter.type === 'lesson') ?? []
  if (!course || units.length < 1 || lessons.length < 1) throw new Error('STUDENT_COURSE_PUBLICATION_GATE_FAILED')
  return { courseId: course.id, units: units.length, lessons: lessons.length }
}

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  const args = process.argv.slice(2)
  const inline = args.find(value => value.startsWith(prefix))?.slice(prefix.length)
  if (inline) return inline
  const index = args.indexOf(`--${name}`)
  return index >= 0 ? args[index + 1] : undefined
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

async function sourceHash(sourceRoot: string, relativePath: string): Promise<string> {
  return createHash('sha256').update(await readFile(join(sourceRoot, relativePath))).digest('hex')
}

const GRADE_DEFINITIONS: Record<string, { code: string; sortOrder: number }> = {
  '一年级': { code: 'grade_1', sortOrder: 1 },
  '二年级': { code: 'grade_2', sortOrder: 2 },
  高中: { code: 'high_school', sortOrder: 20 },
}

async function resolveActiveGrade(prisma: PrismaClient, name: string) {
  const existing = await prisma.grade.findFirst({ where: { name, isActive: 1 }, select: { id: true } })
  if (existing) return existing
  const definition = GRADE_DEFINITIONS[name]
  if (!definition) return null
  const byCode = await prisma.grade.findUnique({ where: { code: definition.code }, select: { id: true, name: true } })
  if (byCode && byCode.name !== name) throw new Error(`STUDENT_GRADE_CODE_CONFLICT:${definition.code}`)
  if (byCode) return prisma.grade.update({ where: { id: byCode.id }, data: { isActive: 1, sortOrder: definition.sortOrder }, select: { id: true } })
  return prisma.grade.create({ data: { code: definition.code, name, isActive: 1, sortOrder: definition.sortOrder }, select: { id: true } })
}

async function writeReport(reportPath: string | undefined, report: Report) {
  if (!reportPath) return
  const output = resolve(reportPath)
  await mkdir(dirname(output), { recursive: true })
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
}

async function main() {
  const sourceRootArg = argument('source-root')
  const storageRootArg = argument('storage-root')
  if (!sourceRootArg || !storageRootArg) throw new Error('必须传入 --source-root=<教材目录> 与 --storage-root=<已入库文件目录>')
  const sourceRoot = resolve(sourceRootArg)
  const storageRoot = resolve(storageRootArg)
  const reportPath = argument('report')
  const report: Report = { sourceRoot, storageRoot, published: [], skipped: [], failed: [] }
  const catalog = buildMarkdownCorpusCatalog(await discoverMarkdown(sourceRoot))
  const prisma = new PrismaClient()
  try {
    const publisher = new StagedTextbookCourseBootstrap(prisma)
    const textbooks = catalog.filter(entry => entry.kind === 'textbook')
    for (const [index, entry] of textbooks.entries()) {
      if (!entry.gradeName || !entry.subjectName) {
        report.skipped.push({ relativePath: entry.relativePath, reason: 'STUDENT_GRADE_OR_SUBJECT_UNMAPPED' })
        continue
      }
      try {
        const [grade, subject] = await Promise.all([
          resolveActiveGrade(prisma, entry.gradeName),
          prisma.subject.findFirst({ where: { name: entry.subjectName, isActive: 1 }, select: { id: true } }),
        ])
        if (!grade || !subject) {
          report.skipped.push({ relativePath: entry.relativePath, reason: 'STUDENT_GRADE_OR_SUBJECT_UNMAPPED' })
          continue
        }
        const expectedSourceHash = await sourceHash(sourceRoot, entry.relativePath)
        const knowledgeBase = await prisma.knowledgeBase.findFirst({
          where: {
            name: entry.knowledgeBaseName,
            subjectId: subject.id,
            OR: [{ gradeId: grade.id }, { gradeId: null }],
            status: { not: 2 },
            documents: { some: { fileHash: expectedSourceHash, totalChunks: { gt: 0 } } },
          },
          select: {
            id: true,
            gradeId: true,
            documents: {
              where: { fileHash: expectedSourceHash, totalChunks: { gt: 0 } },
              select: { id: true },
              orderBy: { id: 'asc' },
              take: 1,
            },
          },
          orderBy: { id: 'asc' },
        })
        const sourceDocumentId = knowledgeBase?.documents[0]?.id
        if (!knowledgeBase || !sourceDocumentId) {
          report.skipped.push({ relativePath: entry.relativePath, reason: 'RAG_KNOWLEDGE_BASE_DEFERRED' })
          continue
        }
        if (knowledgeBase.gradeId !== grade.id) {
          await prisma.knowledgeBase.update({ where: { id: knowledgeBase.id }, data: { gradeId: grade.id } })
        }
        const result = await publisher.run(
          knowledgeBase.id,
          entry.knowledgeBaseName.replace(/^【教材】\s*/, ''),
          -1000 + index,
          storageRoot,
          { allowUnstructuredFallback: true, sourceFileHash: expectedSourceHash, sourceDocumentId },
        )
        const gate = await assertStudentCourseReady(prisma, knowledgeBase.id)
        report.published.push({ relativePath: entry.relativePath, knowledgeBaseId: knowledgeBase.id, ...result, ...gate })
      } catch (error) {
        report.failed.push({ relativePath: entry.relativePath, reason: error instanceof Error ? error.message : 'UNKNOWN_ERROR' })
      }
      await writeReport(reportPath, report)
    }
  } finally {
    await prisma.$disconnect()
  }
  await writeReport(reportPath, report)
  process.stdout.write(`${JSON.stringify({ textbooks: catalog.filter(entry => entry.kind === 'textbook').length, published: report.published.length, skipped: report.skipped.length, failed: report.failed.length })}\n`)
  if (report.failed.length > 0) process.exitCode = 1
}

if (require.main === module) main().catch(error => { process.stderr.write(`${error instanceof Error ? error.message : '教材课程发布失败'}\n`); process.exitCode = 1 })
