import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { Grade8MathLegacyRagCourseBootstrap, grade8MathLegacyRagSource, studentTextbookLegacyRagSource } from '../src/courses-admin/grade8-math-legacy-rag-course-bootstrap'

function harness() {
  let nextId = 1
  const courses: any[] = []
  const chapters: any[] = []
  const knowledgePoints: any[] = []
  const knowledgeBase = {
    id: 56, name: '八年级数学测试资料', gradeId: 8, subjectId: 2, textbookId: 4, grade: { name: '八年级' }, subject: { name: '数学' },
    documents: [{
      id: 467, totalChunks: 106, currentReadyVersionId: null,
      outlines: [{ chapterNo: 1, chapterLabel: '第一章', chapterTitle: '因式分解', sortOrder: 3, sections: [
        { sectionNo: '1', sectionTitle: '提公因式法', sortOrder: 4 },
        { sectionNo: '2', sectionTitle: '公式法', sortOrder: 7 },
      ] }, { chapterNo: 2, chapterLabel: '第二章', chapterTitle: '分式', sortOrder: 9, sections: [] }],
    }],
  }
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeBase: { findUnique: async () => knowledgeBase },
    course: {
      findFirst: async () => courses[0] ?? null,
      create: async ({ data }: any) => { const row = { id: nextId++, ...data }; courses.push(row); return row },
      update: async ({ where, data }: any) => Object.assign(courses.find(row => row.id === where.id), data),
    },
    chapter: {
      findMany: async ({ where }: any) => chapters.filter(row => row.courseId === where.courseId),
      create: async ({ data }: any) => { const row = { id: nextId++, parentId: null, ...data }; chapters.push(row); return row },
      update: async ({ where, data }: any) => Object.assign(chapters.find(row => row.id === where.id), data),
    },
    knowledgePoint: {
      findMany: async ({ where }: any) => knowledgePoints.filter(row => row.chapterId === where.chapterId),
      create: async ({ data }: any) => { const row = { id: nextId++, ...data }; knowledgePoints.push(row); return row },
    },
  }
  return { service: new Grade8MathLegacyRagCourseBootstrap({ $transaction: async (callback: any) => callback(tx) }), knowledgeBase, courses, chapters, knowledgePoints }
}

test('publishes a Grade 8 math course from existing legacy RAG outlines without changing the source', async () => {
  const f = harness()
  f.knowledgeBase.name = '【教材】八年级上册数学鲁教版（五·四学制）'
  const sourceBefore = structuredClone(f.knowledgeBase.documents)
  const result = await f.service.run(56, '【教材】八年级上册数学鲁教版（五·四学制）')

  assert.deepEqual(result, { courseId: 1, sourceDocumentId: 467, units: 2, lessons: 3, status: 'published' })
  assert.deepEqual(f.knowledgeBase.documents, sourceBefore)
  assert.equal(f.courses[0].defaultKnowledgeBaseId, 56)
  assert.equal(f.courses[0].status, 1)
  assert.deepEqual(f.chapters.filter(row => row.type === 'unit').map(row => row.title), ['第一章 因式分解', '第二章 分式'])
  assert.deepEqual(f.chapters.filter(row => row.type === 'lesson').map(row => row.title), ['提公因式法', '公式法', '第二章 分式'])
  assert.ok(f.chapters.filter(row => row.type === 'lesson').every(row => row.content.includes('课前小测')))
  assert.deepEqual(f.knowledgePoints.map(row => row.name), ['提公因式法', '公式法', '第二章 分式'])
})

test('accepts an existing Grade 7 English legacy RAG source without rewriting it', () => {
  const f = harness()
  const source = studentTextbookLegacyRagSource({ ...f.knowledgeBase, grade: { name: '七年级' }, subject: { name: '英语' } })
  assert.equal(source.id, 467)
})

test('reuses the matching course tree and rejects ambiguous or drifting legacy sources', async () => {
  const f = harness()
  await f.service.run(56, '八年级数学')
  await f.service.run(56, '八年级数学')
  assert.equal(f.courses.length, 1)
  assert.equal(f.chapters.length, 5)
  assert.equal(f.knowledgePoints.length, 3)

  f.chapters[0].title = '错误章节'
  await assert.rejects(f.service.run(56, '八年级数学'), { message: 'GRADE8_LEGACY_RAG_COURSE_EXISTING_TREE_DRIFT' })
  assert.throws(() => grade8MathLegacyRagSource({ ...f.knowledgeBase, documents: [...f.knowledgeBase.documents, { ...f.knowledgeBase.documents[0], id: 468 }] }), /GRADE8_LEGACY_RAG_COURSE_SOURCE_SET_INVALID/)
})

test('accepts an existing Grade 7 English legacy RAG source without rewriting it', () => {
  const f = harness()
  const source = studentTextbookLegacyRagSource({
    ...f.knowledgeBase,
    grade: { name: '七年级' },
    subject: { name: '英语' },
  })
  assert.equal(source.id, 467)
})
