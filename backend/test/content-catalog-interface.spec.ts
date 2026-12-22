import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'
import { StudentController } from '../src/student/student.controller'
import { StudentV2Controller } from '../src/student-v2/student-v2.controller'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { TeacherAssignableCursorCodec } from '../src/learning-core/content/implementation/teacher-assignable-cursor'
import { PrismaTeacherAssignableContentSource } from '../src/learning-core/content/adapters/prisma-teacher-assignable-content-source'

const materialState = {
  isTextbook: true, isPublished: true, studentUsable: true, indexMode: 'legacy' as const, availableDocumentCount: 3,
  documentStats: { total: 3, pass: 2, warn: 1, fail: 0, unassessed: 0 }, chunkStats: { total: 12 },
}
const readiness = { read: async (ids: number[]) => {
  assert.deepEqual(ids, [46])
  return new Map([[46, materialState]])
} }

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
  }, undefined, undefined, undefined, undefined, undefined, undefined, readiness)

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
    ...materialState,
  }])
})

test('authorized source preview rechecks access and revision, then returns a bounded canonical chunk only', async () => {
  const accessCalls: any[] = []
  const document = {
    id: 382,
    fileName: '五年级数学下册.pdf',
    fileType: 'pdf',
    fileHash: 'a'.repeat(64),
    qualityStatus: 1,
    chunkStatus: 2,
    knowledgeBase: { id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2, totalChunks: 1 },
  }
  const catalog = new PrismaContentCatalog({
    knowledgeDocument: { findUnique: async () => document },
    knowledgeChunk: {
      findFirst: async () => ({ id: 91, documentId: 382, content: '😀'.repeat(20_001), metadata: { pageStart: 42, pageEnd: 43 } }),
    },
  } as any, {
    canAccess: async (request: any) => { accessCalls.push(request); return true },
  })

  const preview = await catalog.readSourcePreview({
    requesterRef: 'student:8',
    documentRef: 'document:382',
    chunkRef: 'chunk:91',
    revisionRef: `sha256:${'a'.repeat(64)}`,
  })

  assert.deepEqual({ ...preview, content: undefined }, {
    documentRef: 'document:382',
    chunkRef: 'chunk:91',
    revisionRef: `sha256:${'a'.repeat(64)}`,
    documentName: '五年级数学下册.pdf',
    fileType: 'pdf',
    pageStart: 42,
    pageEnd: 43,
    content: undefined,
    truncated: true,
  })
  assert.equal(Array.from(preview.content).length, 20_000)
  assert.deepEqual(accessCalls, [
    { actorRef: 'student:8', action: 'content.read', targetRef: 'knowledge-base:46' },
    { actorRef: 'student:8', action: 'content.read', targetRef: 'knowledge-base:46' },
  ])
  await assert.rejects(() => catalog.readSourcePreview({
    requesterRef: 'student:8',
    documentRef: 'document:382',
    chunkRef: 'chunk:91',
    revisionRef: `sha256:${'b'.repeat(64)}`,
  }), (error: any) => error instanceof LearningCoreError && error.code === 'source_version_changed')
})

test('authorized source preview selects the first document chunk when no chunk ref is supplied', async () => {
  const chunkQueries: any[] = []
  const catalog = new PrismaContentCatalog({
    knowledgeDocument: {
      findUnique: async () => ({
        id: 382,
        fileName: '五年级数学下册.pdf',
        fileType: 'pdf',
        fileHash: 'a'.repeat(64),
        qualityStatus: 1,
        chunkStatus: 2,
        knowledgeBase: { id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2, totalChunks: 2 },
      }),
    },
    knowledgeChunk: {
      findFirst: async (query: unknown) => {
        chunkQueries.push(query)
        return { id: 90, documentId: 382, content: '第一段原文', metadata: null }
      },
    },
  } as any, { canAccess: async () => true })

  const preview = await catalog.readSourcePreview({
    requesterRef: 'student:8',
    documentRef: 'document:382',
    revisionRef: `sha256:${'a'.repeat(64)}`,
  })

  assert.equal(preview.chunkRef, 'chunk:90')
  assert.equal(preview.content, '第一段原文')
  assert.deepEqual(chunkQueries, [{
    where: { documentId: 382 },
    orderBy: { chunkIndex: 'asc' },
    select: { id: true, documentId: true, content: true, metadata: true },
  }])
})

test('a scoped textbook read checks only the selected book and repeats its authorization on every read', async () => {
  const seen: string[] = []
  let allowed = true
  const catalog = new PrismaContentCatalog({
    knowledgeBase: {
      findMany: async ({ where }: any) => {
        assert.equal(where.id, 46)
        assert.equal(where.isActive, 1)
        return [{ id: 46, name: '数学', subject: { id: 2, name: '数学' } }]
      },
    },
  } as any, {
    canAccess: async request => {
      assert.equal(request.actorRef, 'student:8')
      assert.equal(request.action, 'content.read')
      seen.push(request.targetRef)
      return allowed
    },
  }, undefined, undefined, undefined, undefined, undefined, undefined, readiness)
  const query = { requesterRef: 'student:8', contentRef: 'knowledge-base:46' }
  const current = await catalog.listAvailableForLearner(query)
  assert.deepEqual(current.materials.map(row => row.contentRef), [query.contentRef])
  allowed = false
  assert.deepEqual(await catalog.listAvailableForLearner(query), { materials: [], subjects: [] })
  for (const bad of ['grade:46', 'knowledge-base:046', 'knowledge-base:0', 'knowledge-base:1.2', '']) {
    await assert.rejects(catalog.listAvailableForLearner({ ...query, contentRef: bad }), (err: LearningCoreError) => err.code === 'invalid_command')
  }
  assert.deepEqual(seen, [query.contentRef, query.contentRef])
})

test('canonical learner material catalogue uses ContentAccess for every ready candidate and exposes no administrative ids', async () => {
  const calls: any[] = []
  const catalog = new PrismaContentCatalog({
    knowledgeBase: {
      findMany: async () => [
        { id: 47, name: '未授权教材', description: null, version: null, sortOrder: 1, subject: { id: 3, name: '物理', sortOrder: 1 }, grade: null, textbook: null, _count: { documents: 2 } },
        { id: 46, name: '五年级数学下册', description: '人教版教材资料', version: '2026.1', sortOrder: 2, subject: { id: 2, name: '数学', sortOrder: 1 }, grade: { name: '五年级' }, textbook: { name: '人教版五年级下册' }, _count: { documents: 3 } },
      ],
    },
  } as any, {
    canAccess: async (request: any) => {
      calls.push(request)
      return request.targetRef === 'knowledge-base:46'
    },
  }, undefined, undefined, undefined, undefined, undefined, undefined, readiness)

  assert.deepEqual(await catalog.listAvailableForLearner({ requesterRef: 'student:8' }), {
    subjects: [{ subjectRef: 'subject:2', name: '数学' }],
    materials: [{ contentRef: 'knowledge-base:46', title: '五年级数学下册', description: '人教版教材资料', subjectRef: 'subject:2', subject: '数学', grade: '五年级', textbook: '人教版五年级下册', version: '2026.1', ...materialState }],
  })
  assert.deepEqual(calls, [
    { actorRef: 'student:8', action: 'content.read', targetRef: 'knowledge-base:47' },
    { actorRef: 'student:8', action: 'content.read', targetRef: 'knowledge-base:46' },
  ])
})

test('student V1 and V2 adapters both use the shared catalog and keep their response shapes', async () => {
  const queries: any[] = []
  const outlineQueries: any[] = []
  const catalog = {
    listAvailableForLearner: async () => assert.fail('legacy student adapters must not read the canonical learner catalogue'),
    listLearnerKnowledgeScopes: async () => assert.fail('legacy student adapters must not read learner knowledge scopes'),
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
        ...materialState,
      }]
    },
    readOutline: async (query: any) => {
      outlineQueries.push(query)
      return [{
        documentRef: 'document:382',
        revisionRef: `sha256:${'a'.repeat(64)}`,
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
    readSourceAvailability: async () => assert.fail('student adapters must not read source availability'),
    readSourcePreview: async () => assert.fail('student adapters must not preview source material'),
    openSourceFile: async () => assert.fail('student adapters must not open source files'),
    listTeacherAssignableScopes: async () => assert.fail('student adapters must not read teacher assignable scopes'),
    resolveTeacherTaskScope: async () => assert.fail('student adapters must not resolve teacher task scopes'),
    claimTeacherTaskScopeResolution: async () => assert.fail('student adapters must not claim teacher task scopes'),
    resolveTeacherPaperScope: async () => assert.fail('student adapters must not resolve teacher paper scopes'),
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
    {} as any,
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
    indexMode: 'legacy', isTextbook: true, isPublished: true,
    documentStats: { total: 3, pass: 2, warn: 1, fail: 0, unassessed: 0 },
    chunkStats: { total: 12 },
    promptName: null,
  }])
  assert.deepEqual(await v2.getAvailableKnowledgeBases({ user: { id: 8, roles: ['student'], activeRole: 'student' } }, '数学', { subject: '数学' }), [{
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
    { requesterRef: 'student:8', subject: '数学', includePreparing: true },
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
  assert.deepEqual(await v2.getKnowledgeBaseOutline(46, { user: { id: 8, roles: ['student'], activeRole: 'student' } }, {}), outline)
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
        fileHash: 'a'.repeat(64),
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
    revisionRef: `sha256:${'a'.repeat(64)}`,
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

  const malformedRevision = new PrismaContentCatalog({
    knowledgeBase: { findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2 }) },
    knowledgeDocument: { findMany: async () => [{ id: 382, fileName: '五年级数学下册.pdf', fileHash: 'not-a-revision', outlines: [] }] },
  } as any, { canAccess: async () => true })
  assert.deepEqual(await malformedRevision.readOutline({ requesterRef: 'student:8', contentRef: 'knowledge-base:46' }), [])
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
  }, { user: { id: 8, roles: ['student'], activeRole: 'student' }, headers: {} }, {})
  assert.deepEqual(commands[0]?.contentScope, {
    documentRef: 'document:382',
    chapterRef: 'document-outline:101',
    sectionRef: 'document-section:201',
  })
})

test('teacher assignable scopes authorize before source reads, enforce rollout modes, and bind opaque cursors', async () => {
  const previousMode = process.env.TEACHER_ASSIGNABLE_CONTENT_MODE
  const previousAllowlist = process.env.TEACHER_ASSIGNABLE_CONTENT_SHADOW_ALLOWLIST
  const accessCalls: any[] = []
  const sourceCalls: any[] = []
  const source = {
    list: async (query: any) => {
      sourceCalls.push(query)
      return [{
        bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', bindingVersion: 1,
        contentRef: 'knowledge-base:3', contentTitle: '教材', courseRef: 'course:2', courseTitle: '课程',
        lessonRef: 'lesson:4', lessonTitle: '课时', documentRef: 'document:5', documentVersionRef: 'document-version:5:1',
        documentVersionGeneration: 1, documentTitle: '教材.pdf', subject: '数学', grade: '五年级', textbook: '人教版',
        knowledgePoints: [{ knowledgePointRef: 'knowledge-point:6', displayName: '分数' }],
      }, {
        bindingRef: 'course-content-binding:22222222-2222-4222-8222-222222222222', bindingVersion: 1,
        contentRef: 'knowledge-base:3', contentTitle: '教材', courseRef: 'course:2', courseTitle: '课程',
        lessonRef: 'lesson:4', lessonTitle: '课时', documentRef: 'document:5', documentVersionRef: 'document-version:5:1',
        documentVersionGeneration: 1, documentTitle: '教材.pdf', subject: '数学', grade: '五年级', textbook: '人教版', knowledgePoints: [],
      }]
    },
  }
  let clock = new Date('2026-08-29T00:00:00.000Z')
  const makeCatalog = (mode: string, allowlist?: string) => new PrismaContentCatalog({} as any, {} as any, {
    listAuthorizedClasses: async (query: any) => { accessCalls.push(query); return { classes: [{ classRef: 'class:9' }], auditRef: 'audit:1' } },
  } as any, source as any, new TeacherAssignableCursorCodec('x'.repeat(32), () => clock), { mode, shadowAllowlist: allowlist })
  const query: any = { actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', limit: 1, context: { requestId: 'request-109', correlationId: 'correlation-109', occurredAt: '2026-08-29T00:00:00.000Z' } }
  try {
    const catalog = makeCatalog('off')
    await assert.rejects(() => catalog.listTeacherAssignableScopes(query), (error: any) => error instanceof LearningCoreError && error.code === 'dependency_unavailable')
    assert.equal(sourceCalls.length, 0)
    await assert.rejects(() => makeCatalog('shadow').listTeacherAssignableScopes(query), (error: any) => error.code === 'forbidden')
    await assert.rejects(() => makeCatalog('shadow', 'teacher:7,').listTeacherAssignableScopes(query), (error: any) => error.code === 'dependency_unavailable')
    await assert.rejects(() => makeCatalog('shadow', 'teacher:8').listTeacherAssignableScopes(query), (error: any) => error.code === 'forbidden')
    assert.equal(sourceCalls.length, 0)
    const shadowCatalog = makeCatalog('shadow', 'teacher:7,teacher:7')
    const first = await shadowCatalog.listTeacherAssignableScopes(query)
    assert.equal(first.items.length, 1)
    assert.ok(first.nextCursor)
    await shadowCatalog.listTeacherAssignableScopes({ ...query, cursor: first.nextCursor })
    assert.deepEqual(sourceCalls[1].after, { courseRef: 'course:2', lessonRef: 'lesson:4', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111' })
    clock = new Date('2026-08-29T00:16:00.000Z')
    await assert.rejects(() => shadowCatalog.listTeacherAssignableScopes({ ...query, cursor: first.nextCursor }), (error: any) => error.code === 'invalid_command')
    await assert.rejects(() => shadowCatalog.listTeacherAssignableScopes({ ...query, classRef: 'class:10' }), (error: any) => error.code === 'forbidden')
    assert.equal(sourceCalls.length, 2)
    assert.equal(accessCalls.length, 8)
  } finally {
    if (previousMode === undefined) delete process.env.TEACHER_ASSIGNABLE_CONTENT_MODE
    else process.env.TEACHER_ASSIGNABLE_CONTENT_MODE = previousMode
    if (previousAllowlist === undefined) delete process.env.TEACHER_ASSIGNABLE_CONTENT_SHADOW_ALLOWLIST
    else process.env.TEACHER_ASSIGNABLE_CONTENT_SHADOW_ALLOWLIST = previousAllowlist
  }
})

test('teacher assignable source uses valid Project relations and pushes pair/search/keyset to Prisma', async () => {
  const calls: any[] = []
  const store = {
    projectCourse: { findMany: async (input: any) => { calls.push(input); return [{ courseId: 2, project: { knowledgeBases: [{ knowledgeBaseId: 3 }] } }] } },
    courseContentScopeBinding: { findMany: async (input: any) => { calls.push(input); return [{ bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', stateVersion: 2, lesson: { id: 10, title: '课时', type: 'lesson', course: { id: 2, name: '课程', subject: { name: '数学' }, grade: null, textbook: null }, knowledgePoints: [{ id: 6, name: '直属', chapterId: 10 }, { id: 7, name: '单元点', chapterId: 8 }] }, documentVersion: { versionRef: 'document-version:5:1', generation: 1, status: 'ready', sourceFileNameSnapshot: '教材.pdf', document: { id: 5, knowledgeBase: { id: 3, name: '教材' } } }, outlineVersion: null, sectionVersion: null }] } },
  }
  const audits: any[] = []
  const result = await new PrismaTeacherAssignableContentSource(store, event => audits.push(event)).list({ classRef: 'class:9', normalizedQuery: '稀疏', after: { courseRef: 'course:2', lessonRef: 'lesson:10', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111' }, limit: 20 })
  assert.equal(result[0].knowledgePoints.length, 1)
  assert.deepEqual(audits, [{ event: 'teacher_assignable_content_excluded_non_lesson_knowledge_points', count: 1 }])
  assert.match(JSON.stringify(calls[0]), /"classes"/)
  assert.match(JSON.stringify(calls[0]), /"knowledgeBases"/)
  assert.match(JSON.stringify(calls[1]), /"take":21/)
  assert.match(JSON.stringify(calls[1]), /"courseId":2/)
  assert.match(JSON.stringify(calls[1]), /"id":10/)
  assert.doesNotMatch(JSON.stringify(calls[0]), /projectClasses|projectKnowledgeBases/)
})
