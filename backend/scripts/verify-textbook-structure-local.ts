import * as assert from 'node:assert/strict'
import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { TextbookKnowledgeReviewService } from '../src/courses-admin/textbook-knowledge-review.service'
import { LocalDocumentVersionSourceStorage } from '../src/knowledge-admin/local-document-version-source-storage'

const args = process.argv.slice(2)
const option = (name: string) => { const index = args.indexOf(`--${name}`); return index < 0 ? undefined : args[index + 1] }
const sourceRoot = realpathSync(option('source-root') || process.env.DOCUMENT_VERSION_SOURCE_ROOT || (() => { throw Error('ACTUAL_SOURCE_ROOT_REQUIRED') })())
const expectedDataDirectory = option('expected-data-directory') || '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-staging/postgres/data'
process.env.DOCUMENT_VERSION_SOURCE_ROOT = sourceRoot
const prisma = new PrismaClient({ datasources: { db: { url: 'postgresql://xiangyang_staging@127.0.0.1:55433/xiangyang_staging?schema=public' } } })

async function main() {
  const identity = (await prisma.$queryRawUnsafe<any[]>("SELECT current_database() AS db,inet_server_port() AS port,current_setting('data_directory') AS data"))[0]
  assert.equal(identity.db, 'xiangyang_staging'); assert.equal(identity.port, 55433); assert.equal(identity.data, resolve(expectedDataDirectory))
  const actor = await prisma.userRole.findFirstOrThrow({ where: { role: { name: 'admin_super' } }, select: { userId: true } })
  const storage = new LocalDocumentVersionSourceStorage({ sourceRoot })
  const service = new TextbookKnowledgeReviewService(prisma, storage)
  const row = await prisma.chapter.findUniqueOrThrow({ where: { id: 693 } }); assert.equal(row.lessonContent, null)
  const detail = await service.getPointDetail(1392, actor.userId); assert.ok(detail.structure)
  assert.equal(detail.structure.questions.length, 5); assert.equal(detail.structure.blocks.length, 8)
  assert.equal(detail.structure.figures.length, 7); assert.equal(detail.structure.knowledgePoints.length, 2); assert.equal(detail.description?.length, 1126)
  assert.ok(detail.structure.blocks.find(block => block.role === 'explanation')?.text.includes('△ABC≌△DEC'))
  assert.ok(detail.structure.figures.every(figure => figure.imageData)); assert.ok(detail.structure.questions.every(question => question.scoreable === false))
  const source = await service.getStructuredSourceFile(1392, actor.userId, detail.structure.batchId)
  const opened = await storage.resolveImmutablePath(source.storageObjectRef); assert.ok(opened.sizeBytes > 1000)
  await assert.rejects(service.getStructuredSourceFile(1392, actor.userId, 'wrong'), /结构候选已变化/)
  const points = await prisma.knowledgePoint.findMany({ where: { chapter: { courseId: 62 } }, select: { id: true } })
  let privateCandidates = 0
  for (const point of points) { const readback = await service.getPointDetail(point.id, actor.userId); if (readback.structure) { assert.ok(readback.structure.blocks.length); privateCandidates++ } }
  assert.equal(privateCandidates, 34)
  const shared = await prisma.$queryRawUnsafe<any[]>("SELECT count(*)::int AS n FROM public.chapters WHERE course_id=62 AND lesson_content ? 'textbookStructure'")
  assert.equal(shared[0].n, 0)
  console.log(JSON.stringify({ at: new Date().toISOString(), detail: 'actual_root_source_bound_candidate_readback_pass', databaseIdentity: identity, actualSourceRoot: sourceRoot, blocks: 8, points: 2, questions: 5, figures: 7, pdfBytes: opened.sizeBytes, bindingVersion: detail.structure.source.bindingDocumentVersionRef, manifestHash: detail.structure.source.manifestHash, pdfHash: detail.structure.source.pdfHash, originalTextUnchanged: true, privateCandidates, sharedLessonCandidateFields: 0, databaseWritesPerformed: false }))
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => prisma.$disconnect())
