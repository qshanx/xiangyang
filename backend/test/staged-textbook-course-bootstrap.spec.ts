import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StagedTextbookCourseBootstrap, stagedTextbookCoursePlans } from '../src/courses-admin/staged-textbook-course-bootstrap'

function harness(gradeName = '七年级') {
  let nextId = 1
  const courses: any[] = []
  const chapters: any[] = []
  const knowledgePoints: any[] = []
  const knowledgeBase = {
    id: 701, name: '【教材】七年级上册地理鲁教版（五·四学制）', gradeId: 7, subjectId: 5, status: 0, isActive: 0,
    grade: { name: gradeName }, subject: { name: '地理' }, documents: [
      { id: 7010, filePath: '/data/xiangyang/backend/uploads/legacy/old-geography.md', fileHash: 'old', totalChunks: 10, currentReadyVersionId: null, outlines: [{ chapterNo: 99, chapterLabel: '旧目录', chapterTitle: '不应使用', sortOrder: 0, sections: [] }] },
      { id: 702, filePath: '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7/a.md', fileHash: 'target', totalChunks: 80, currentReadyVersionId: 703, outlines: [
      { chapterNo: 1, chapterLabel: '第一章', chapterTitle: '地球和地图', sortOrder: 0, sections: [{ sectionNo: '1.1', sectionTitle: '地球的形状和大小', sortOrder: 0 }] },
      { chapterNo: 2, chapterLabel: '第二章', chapterTitle: '陆地和海洋', sortOrder: 1, sections: [] },
    ] }],
  }
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeBase: {
      findUnique: async () => knowledgeBase,
      update: async ({ data }: any) => Object.assign(knowledgeBase, data),
    },
    course: {
      findFirst: async ({ where }: any) => courses.find(row => row.defaultKnowledgeBaseId === where.defaultKnowledgeBaseId) ?? null,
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
  return { service: new StagedTextbookCourseBootstrap({ $transaction: async (callback: any) => callback(tx) }), courses, chapters, knowledgePoints, knowledgeBase }
}

test('publishes only the existing textbook outline as a student course', async () => {
  const f = harness()
  const result = await f.service.run(701, '七年级上册地理鲁教版（五·四学制）', -94, '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7')
  assert.deepEqual(result, { courseId: 1, sourceDocumentId: 702, units: 2, lessons: 2, status: 'published' })
  assert.equal(f.courses[0].defaultKnowledgeBaseId, 701)
  assert.equal(f.courses[0].status, 1)
  assert.equal(f.knowledgeBase.status, 1)
  assert.equal(f.knowledgeBase.isActive, 1)
  assert.deepEqual(f.chapters.filter(row => row.type === 'unit').map(row => row.title), ['第一章 地球和地图', '第二章 陆地和海洋'])
  assert.deepEqual(f.chapters.filter(row => row.type === 'lesson').map(row => row.title), ['地球的形状和大小', '第二章 陆地和海洋'])
  await f.service.run(701, '七年级上册地理鲁教版（五·四学制）', -94, '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7')
  assert.equal(f.courses.length, 1)
})

test('allows another mapped student grade to publish its accepted RAG source', async () => {
  const f = harness('八年级')
  const result = await f.service.run(701, '八年级上册地理鲁教版（五·四学制）', -94, '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7')
  assert.equal(result.status, 'published')
})

test('publishes the exact staged source even when its accepted file uses a historical storage path', async () => {
  const f = harness()
  f.knowledgeBase.documents[1].filePath = '/data/xiangyang/backend/uploads/legacy-preserved/a.md'
  const result = await f.service.run(701, '七年级上册地理鲁教版（五·四学制）', -94, '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7', { sourceFileHash: 'target' })
  assert.equal(result.sourceDocumentId, 702)
})

test('uses the selected source document when legacy imports contain duplicate hashes', async () => {
  const f = harness()
  f.knowledgeBase.documents.push({ id: 704, filePath: '/data/xiangyang/backend/uploads/duplicate.md', fileHash: 'target', totalChunks: 80, currentReadyVersionId: null, outlines: [] } as any)
  const result = await f.service.run(701, '七年级上册地理鲁教版（五·四学制）', -94, '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7', { sourceDocumentId: 702 })
  assert.equal(result.sourceDocumentId, 702)
})

test('rejects an empty directory instead of inventing a course', () => {
  assert.throws(() => stagedTextbookCoursePlans([]), /STAGED_TEXTBOOK_COURSE_SOURCE_SET_INVALID/)
})

test('creates a clearly labelled knowledge-base entry when urgent publication allows an unstructured textbook', () => {
  assert.deepEqual(stagedTextbookCoursePlans([], { allowUnstructuredFallback: true }), [{
    title: '教材知识库',
    sortOrder: 0,
    lessons: [{
      title: '教材导学',
      sortOrder: 0,
      content: '本课程已接入教材知识库，可直接向 AI 学习教练提问教材内容。章节目录正在整理中，暂不以此入口展示未校验的章节名称。',
    }],
  }])
})

test('falls back to 教材导学 rather than publishing a malformed directory', () => {
  assert.deepEqual(stagedTextbookCoursePlans([{ chapterNo: 1, chapterLabel: '', chapterTitle: '', sortOrder: 0, sections: [] }], { allowUnstructuredFallback: true }), [{
    title: '教材知识库',
    sortOrder: 0,
    lessons: [{
      title: '教材导学',
      sortOrder: 0,
      content: '本课程已接入教材知识库，可直接向 AI 学习教练提问教材内容。章节目录正在整理中，暂不以此入口展示未校验的章节名称。',
    }],
  }])
})
