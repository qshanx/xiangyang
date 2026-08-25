import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { StudentController } from '../src/student/student.controller'
import { StudentV2Controller } from '../src/student-v2/student-v2.controller'

test('a future learning entry lists only ready, authorized textbooks through stable public references', async () => {
  const accessCalls: any[] = []
  const catalog = new PrismaContentCatalog({
    subject: {
      findFirst: async () => ({ id: 2, name: '数学' }),
    },
    knowledgeBase: {
      findMany: async () => [
        {
          id: 46,
          name: '五年级数学下册',
          description: '人教版教材资料',
          version: '2026.1',
          sortOrder: 2,
          grade: { name: '五年级' },
          textbook: { name: '人教版五年级下册' },
          _count: { documents: 3 },
        },
        {
          id: 47,
          name: '未授权教材',
          description: null,
          version: null,
          sortOrder: 1,
          grade: { name: '五年级' },
          textbook: { name: '未授权版本' },
          _count: { documents: 2 },
        },
      ],
    },
  } as any, {
    canAccess: async (request: any) => {
      accessCalls.push(request)
      return request.targetRef === 'knowledge-base:46'
    },
  })

  const result = await catalog.listAvailable({
    requesterRef: 'student:8',
    subject: '数学',
  })

  assert.deepEqual(accessCalls, [
    { actorRef: 'student:8', action: 'content.read', targetRef: 'knowledge-base:46' },
    { actorRef: 'student:8', action: 'content.read', targetRef: 'knowledge-base:47' },
  ])
  assert.deepEqual(result, [{
    contentRef: 'knowledge-base:46',
    title: '五年级数学下册',
    description: '人教版教材资料',
    subject: '数学',
    grade: '五年级',
    textbook: '人教版五年级下册',
    version: '2026.1',
    availableDocumentCount: 3,
  }])
})

test('student V1 and V2 adapters both use the shared catalog and keep their response shapes', async () => {
  const queries: any[] = []
  const outlineQueries: any[] = []
  const catalog = {
    listAvailable: async (query: any) => {
      queries.push(query)
      return [{
        contentRef: 'knowledge-base:46',
        title: '五年级数学下册',
        description: '人教版教材资料',
        subject: '数学',
        grade: '五年级',
        textbook: '人教版五年级下册',
        version: '2026.1',
        availableDocumentCount: 3,
      }]
    },
    readOutline: async (query: any) => {
      outlineQueries.push(query)
      return [{
        documentRef: 'document:382',
        title: '五年级数学下册.pdf',
        chapters: [{
          chapterRef: 'document-outline:101',
          label: '第四单元',
          title: '分数的意义和性质',
          pageStart: 41,
          pageEnd: 68,
          sections: [{
            sectionRef: 'document-section:201',
            label: '1',
            title: '分数的意义',
            page: 42,
          }],
        }],
      }]
    },
  }
  const v1 = new (StudentController as any)(
    { getSubjectKbs: async () => assert.fail('V1 adapter must not query the legacy service') },
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    catalog,
  ) as StudentController
  const v2 = new StudentV2Controller(
    { getAvailableKnowledgeBases: async () => assert.fail('V2 adapter must not query the legacy service') } as any,
    {} as any,
    catalog,
  )

  assert.deepEqual(await v1.getSubjectKbs('数学', { user: { id: 8 } }), [{
    id: 46,
    name: '五年级数学下册',
    description: '人教版教材资料',
    subjectName: '数学',
    gradeName: '五年级',
    textbookName: '人教版五年级下册',
    version: '2026.1',
    studentUsable: true,
    documentStats: { total: 3, pass: 3, warn: 0, fail: 0, unassessed: 0 },
    chunkStats: { total: 0 },
    promptName: null,
  }])
  assert.deepEqual(await v2.getAvailableKnowledgeBases({ user: { id: 8 } }, '数学'), [{
    id: 46,
    name: '五年级数学下册',
    description: '人教版教材资料',
    grade: '五年级',
    textbook: '人教版五年级下册',
    version: '2026.1',
    availableDocs: 3,
    available: true,
  }])
  assert.deepEqual(queries, [
    { requesterRef: 'student:8', subject: '数学' },
    { requesterRef: 'student:8', subject: '数学' },
  ])
  const outline = [{
    documentId: 382,
    title: '五年级数学下册.pdf',
    chapters: [{
      id: 101,
      label: '第四单元',
      title: '分数的意义和性质',
      pageStart: 41,
      pageEnd: 68,
      sections: [{ id: 201, label: '1', title: '分数的意义', page: 42 }],
    }],
  }]
  assert.deepEqual(await v1.getKnowledgeBaseOutline(46, { user: { id: 8 } }), outline)
  assert.deepEqual(await v2.getKnowledgeBaseOutline(46, { user: { id: 8 } }), outline)
  assert.deepEqual(outlineQueries, [
    { requesterRef: 'student:8', contentRef: 'knowledge-base:46' },
    { requesterRef: 'student:8', contentRef: 'knowledge-base:46' },
  ])
})

test('a future learning entry reads only the authorized textbook outline with stable chapter references', async () => {
  const catalog = new PrismaContentCatalog({
    knowledgeBase: { findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }) },
    knowledgeDocument: {
      findMany: async () => [{
        id: 382,
        fileName: '五年级数学下册.pdf',
        outlines: [{
          id: 101,
          chapterLabel: '第四单元',
          chapterTitle: '分数的意义和性质',
          pageStart: 41,
          pageEnd: 68,
          sections: [{ id: 201, sectionNo: '1', sectionTitle: '分数的意义', pageNumber: 42 }],
        }],
      }],
    },
  } as any, {
    canAccess: async () => true,
  })

  assert.deepEqual(await catalog.readOutline({
    requesterRef: 'student:8',
    contentRef: 'knowledge-base:46',
  }), [{
    documentRef: 'document:382',
    title: '五年级数学下册.pdf',
    chapters: [{
      chapterRef: 'document-outline:101',
      label: '第四单元',
      title: '分数的意义和性质',
      pageStart: 41,
      pageEnd: 68,
      sections: [{
        sectionRef: 'document-section:201',
        label: '1',
        title: '分数的意义',
        page: 42,
      }],
    }],
  }])
})

test('V1 and V2 question adapters carry one selected textbook scope into LearningUnit', async () => {
  const v1 = new (StudentController as any)({}, {}, {}, {}, {}) as StudentController
  const command = (v1 as any).buildLearningCommand(9, {
    content: '这一节怎样理解？',
    documentId: 382,
    chapterId: 101,
    sectionId: 201,
  }, { user: { id: 8, name: '小明' }, headers: {} })
  assert.deepEqual(command.contentScope, {
    documentRef: 'document:382',
    chapterRef: 'document-outline:101',
    sectionRef: 'document-section:201',
  })

  const commands: any[] = []
  const v2 = new StudentV2Controller({} as any, {
    execute: async (value: any) => {
      commands.push(value)
      return {
        answer: { content: '答案', sources: [] },
        messages: {
          learner: { messageRef: 'student-v2-message:1', conversationRef: 'student-v2:9', role: 'user', content: '问题', sequence: 1, occurredAt: new Date().toISOString() },
          tutor: { messageRef: 'student-v2-message:2', conversationRef: 'student-v2:9', role: 'assistant', content: '答案', sequence: 2, occurredAt: new Date().toISOString() },
        },
        evidenceRefs: [],
        nextAction: 'continue',
      }
    },
  } as any)
  await v2.sendMessage(9, {
    content: '这一节怎样理解？',
    documentId: 382,
    chapterId: 101,
    sectionId: 201,
  }, { user: { id: 8 }, headers: {} })
  assert.deepEqual(commands[0]?.contentScope, {
    documentRef: 'document:382',
    chapterRef: 'document-outline:101',
    sectionRef: 'document-section:201',
  })
})
