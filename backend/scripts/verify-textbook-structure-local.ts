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
  assert.equal(detail.structure.figures.length, 7); assert.equal(detail.structure.knowledgePoints.length, args.includes('--semantic')?3:2); assert.equal(detail.description?.length, 1126)
  assert.ok(detail.structure.blocks.find(block => block.role === 'explanation')?.text.includes('△ABC≌△DEC'))
  assert.ok(detail.structure.figures.every(figure => figure.imageData)); assert.ok(detail.structure.questions.every(question => question.scoreable === false))
  const source = await service.getStructuredSourceFile(1392, actor.userId, detail.structure.batchId)
  const opened = await storage.resolveImmutablePath(source.storageObjectRef); assert.ok(opened.sizeBytes > 1000)
  await assert.rejects(service.getStructuredSourceFile(1392, actor.userId, 'wrong'), /结构候选已变化/)
  const points = await prisma.knowledgePoint.findMany({ where: { chapter: { courseId: 62 } }, select: { id: true } })
  let privateCandidates = 0
  const coverage:any[]=[]
  for (const point of points) { const readback = await service.getPointDetail(point.id, actor.userId); if (readback.structure) {
    assert.ok(readback.structure.blocks.length); privateCandidates++
    const structure=readback.structure
    const boundOriginal=await service.getStructuredSourceFile(point.id,actor.userId,structure.batchId);assert.equal(boundOriginal.storageObjectRef,source.storageObjectRef)
    coverage.push({sectionCode:structure.sectionCode,pointId:point.id,blocks:structure.blocks.length,semanticPoints:structure.knowledgePoints.filter(point=>point.aiExplanation).length,cropImages:structure.figures.filter(figure=>figure.imageData).length,pagePreviews:structure.pagePreviews?.length||0,batchId:structure.batchId,legacySourceReason:readback.sourceReason,structuredOriginalVerified:true})
    if(args.includes('--semantic')&&structure.sectionCode==='1-1'){
      assert.equal(structure.knowledgePoints.length,args.includes('--wholebook')?18:17);assert.equal(structure.figures.length,39);assert.equal(structure.questions.length,args.includes('--wholebook')?34:30);assert.equal(structure.exampleSolutions?.length,4);assert.equal(structure.pagePreviews?.length,14)
      assert.ok(structure.figures.every(figure=>figure.imageData));assert.ok(structure.knowledgePoints.every(point=>point.aiExplanation?.label==='AI整理'&&point.state==='pending'))
      const originalPage=await service.getStructuredSourceFile(point.id,actor.userId,structure.batchId);assert.equal(originalPage.storageObjectRef,source.storageObjectRef)
      await assert.rejects(service.getStructuredSourceFile(point.id,actor.userId,'math-structure:old-semantic'),/结构候选已变化/)
    }
  } }
  assert.equal(privateCandidates, 34)
  if(args.includes('--semantic'))assert.ok(coverage.some(section=>section.sectionCode==='1-1'&&section.semanticPoints===(args.includes('--wholebook')?18:17)))
  const offlineCoverage:any[]=[]
  if(args.includes('--wholebook')){for(const code of ['1-6','2-5','3-4','5-4']){const recap=await service.getOfflineSection(62,code,actor.userId);assert.equal(recap.bindingState,'unbound_course_source_anchor');assert.ok(recap.structure.blocks.length);const original=await service.getStructuredSourceFile(62,actor.userId,recap.structure.batchId,code);assert.equal(original.storageObjectRef,source.storageObjectRef);await assert.rejects(service.getStructuredSourceFile(62,actor.userId,'old',code),/结构候选已变化/);offlineCoverage.push({sectionCode:code,blocks:recap.structure.blocks.length,batchId:recap.structure.batchId,sourceAvailable:true,bindingState:recap.bindingState})}const targetCourse=await prisma.course.findUniqueOrThrow({where:{id:62},select:{textbookId:true}});const books=await service.listBooks(actor.userId,{textbookId:targetCourse.textbookId!,pageSize:20});assert.equal(books.items.find((item:any)=>item.courseId===62)?.offlineSections.length,4)}
  const shared = await prisma.$queryRawUnsafe<any[]>("SELECT count(*)::int AS n FROM public.chapters WHERE course_id=62 AND lesson_content ? 'textbookStructure'")
  assert.equal(shared[0].n, 0)
  console.log(JSON.stringify({ at: new Date().toISOString(), detail: 'actual_root_source_bound_candidate_readback_pass', databaseIdentity: identity, actualSourceRoot: sourceRoot, blocks: 8, points: detail.structure.knowledgePoints.length, questions: 5, figures: 7, pdfBytes: opened.sizeBytes, bindingVersion: detail.structure.source.bindingDocumentVersionRef, manifestHash: detail.structure.source.manifestHash, pdfHash: detail.structure.source.pdfHash, originalTextUnchanged: true, privateCandidates, coverage, offlineCoverage, sharedLessonCandidateFields: 0, databaseWritesPerformed: false }))
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => prisma.$disconnect())
