import 'dotenv/config'

import { createHash } from 'node:crypto'
import { copyFile, readFile, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { prepareGrade9UpperMathPrivateReviewCandidate } from './prepare-grade9-upper-math-private-review-candidate'

const COURSE_ID = 78
const KNOWLEDGE_BASE_ID = 70
const TEXTBOOK_ID = 2
const SOURCE_HASH = '28452043ac6f87533e7d4bc454338f478286544dc68e70396d2b3a58f606ef75'
const SOURCE_NAME = '【教材】九年级上册数学鲁教版（五·四学制）.pdf'
const EXPECTED_COURSE_NAME = '九年级上册数学鲁教版（五·四学制）'
const EXPECTED_SECTIONS = 30
const EXPECTED_UNITS = 5

function argument(name: string) {
  const prefix = `--${name}=`
  const inline = process.argv.slice(2).find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = process.argv.indexOf(`--${name}`)
  const value = index < 0 ? undefined : process.argv[index + 1]
  return value && !value.startsWith('--') ? value : undefined
}

async function sha256(path: string) {
  return createHash('sha256').update(await readFile(path)).digest('hex')
}

function requireStagingDatabase() {
  const url = new URL(process.env.DATABASE_URL || '')
  if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.pathname !== '/xiangyang_staging') {
    throw new Error('GRADE9_UPPER_MATH_LOCAL_STAGING_DATABASE_REQUIRED')
  }
}

async function main() {
  if (!process.argv.includes('--apply')) throw new Error('GRADE9_UPPER_MATH_APPLY_REQUIRED')
  requireStagingDatabase()
  const sourcePath = resolve(argument('source') || '')
  const manifestPath = resolve(argument('manifest') || '')
  const backupPath = resolve(argument('backup') || '')
  if (!sourcePath || !manifestPath || !backupPath) throw new Error('GRADE9_UPPER_MATH_ARGUMENT_REQUIRED')
  const [sourceStats, manifestBytes, policyBytes] = await Promise.all([
    stat(sourcePath), readFile(manifestPath), readFile(resolve(__dirname, 'policies/grade9-upper-math-private-review.json')),
  ])
  if (!sourceStats.isFile() || !sourceStats.size || await sha256(sourcePath) !== SOURCE_HASH) throw new Error('GRADE9_UPPER_MATH_SOURCE_HASH_MISMATCH')
  const manifest = JSON.parse(manifestBytes.toString('utf8'))
  const policy = JSON.parse(policyBytes.toString('utf8'))
  prepareGrade9UpperMathPrivateReviewCandidate(policy, manifest, manifest.review)

  const incomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  if (!incomingRoot) throw new Error('DOCUMENT_VERSION_SOURCE_INCOMING_ROOT_REQUIRED')
  const runRef = `grade9-upper-math-pending-review-${Date.now()}`
  const incomingSource = join(incomingRoot, `${runRef}.pdf`)
  const incomingManifest = join(incomingRoot, `${runRef}.json`)
  await Promise.all([copyFile(sourcePath, incomingSource), writeFile(incomingManifest, manifestBytes, { flag: 'wx', mode: 0o600 })])

  const [{ DatabaseModule }, { KnowledgeAdminModule }, { VerifiedTextbookImportService }] = await Promise.all([
    import('../src/database/database.module'), import('../src/knowledge-admin/knowledge-admin.module'),
    import('../src/knowledge-admin/verified-textbook-import.service'),
  ])
  @Module({ imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: [] }), DatabaseModule, KnowledgeAdminModule] })
  class Grade9UpperMathPendingReviewModule {}
  const app = await NestFactory.createApplicationContext(Grade9UpperMathPendingReviewModule, { logger: ['error', 'warn'] })
  try {
    const prisma: any = app.get('PRISMA')
    const [before, course] = await Promise.all([
      prisma.knowledgeBase.findUnique({
        where: { id: KNOWLEDGE_BASE_ID },
        select: {
          id: true, name: true, isActive: true, grade: { select: { name: true } }, subject: { select: { name: true } }, textbookId: true, createdById: true,
          documents: { select: { id: true, fileName: true, fileHash: true, currentReadyVersion: { select: { versionRef: true, status: true } } } },
        },
      }),
      prisma.course.findUnique({ where: { id: COURSE_ID }, select: {
        id: true, name: true, defaultKnowledgeBaseId: true, textbookId: true, status: true,
        chapters: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: {
          id: true, title: true, type: true, parentId: true, sortOrder: true,
          knowledgePoints: { select: { id: true, name: true, description: true, textbookReview: { select: { knowledgePointId: true } }, questions: { select: { questionId: true } } }, },
          contentScopeBindings: { select: { id: true } },
        } },
      } }),
    ])
    if (!before || before.name !== '【教材】九年级上册数学鲁教版（五·四学制）' || before.isActive !== 1 || before.grade?.name !== '九年级' || before.subject?.name !== '数学' || !before.createdById || ![null, TEXTBOOK_ID].includes(before.textbookId)) throw new Error('GRADE9_UPPER_MATH_KNOWLEDGE_BASE_INVALID')
    if (!course || course.name !== EXPECTED_COURSE_NAME || course.defaultKnowledgeBaseId !== KNOWLEDGE_BASE_ID || ![null, TEXTBOOK_ID].includes(course.textbookId)) throw new Error('GRADE9_UPPER_MATH_COURSE_INVALID')
    await writeFile(backupPath, `${JSON.stringify({ schemaVersion: 1, action: 'grade9_upper_math_pending_review_import', createdAt: new Date().toISOString(), sourceHash: SOURCE_HASH, course: { id: course.id, lessonCount: course.chapters.length, status: course.status }, knowledgeBase: { id: before.id, documentCount: before.documents.length, documents: before.documents.map((document: any) => ({ id: document.id, fileName: document.fileName, fileHash: document.fileHash, versionRef: document.currentReadyVersion?.versionRef ?? null })) } }, null, 2)}\n`, { flag: 'wx', mode: 0o600 })

    const existingPdf = before.documents.find((document: any) => document.fileHash === SOURCE_HASH)
    const importer = app.get(VerifiedTextbookImportService)
    const imported = await importer.importTeacherReviewable({
      knowledgeBaseId: KNOWLEDGE_BASE_ID, actorId: before.createdById,
      source: { path: incomingSource, originalname: SOURCE_NAME, size: sourceStats.size } as Express.Multer.File,
      manifest: { path: incomingManifest, originalname: basename(manifestPath), size: manifestBytes.length } as Express.Multer.File,
      ...(existingPdf ? { targetDocumentId: existingPdf.id } : {}),
    })
    if (imported.status !== 'ready' || !imported.versionRef || imported.sourceHash !== SOURCE_HASH || !imported.course) throw new Error('GRADE9_UPPER_MATH_VERSION_NOT_READY')
    const courseReceipt = imported.course
    if (courseReceipt.courseId !== COURSE_ID || courseReceipt.units !== EXPECTED_UNITS || courseReceipt.lessons !== EXPECTED_SECTIONS
      || courseReceipt.bindings !== EXPECTED_SECTIONS || courseReceipt.knowledgePoints.total !== EXPECTED_SECTIONS || courseReceipt.status !== 'published') {
      throw new Error('GRADE9_UPPER_MATH_COURSE_SYNC_INVALID')
    }
    process.stdout.write(`${JSON.stringify({ action: 'grade9_upper_math_pending_review_import', courseId: COURSE_ID, knowledgeBaseId: KNOWLEDGE_BASE_ID, documentId: imported.documentId, documentVersionRef: imported.versionRef, sourceHash: SOURCE_HASH, courseStatus: courseReceipt.status, units: courseReceipt.units, lessons: courseReceipt.lessons, bindings: courseReceipt.bindings, knowledgePoints: courseReceipt.knowledgePoints.total, createdKnowledgePoints: courseReceipt.knowledgePoints.created, reusedKnowledgePoints: courseReceipt.knowledgePoints.updated, reviewState: 'pending_human_review', questionBankWrites: 0, scoreableQuestions: 0, backup: backupPath })}\n`)
  } finally {
    await unlink(incomingSource).catch(() => undefined)
    await unlink(incomingManifest).catch(() => undefined)
    await app.close()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE9_UPPER_MATH_IMPORT_FAILED'}\n`)
    process.exitCode = 1
  })
}
