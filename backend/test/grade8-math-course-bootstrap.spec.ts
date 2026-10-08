import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { Grade8MathCourseBootstrap, isSupplementaryTextbookOutline } from '../src/courses-admin/grade8-math-course-bootstrap'
import { Grade9TeacherReviewableCourseSyncService } from '../src/knowledge-admin/grade9-teacher-reviewable-course-sync.service'

test('Grade 9 ready receipt replay checks the locked current root before any course synchronization', async () => {
  for (const subject of ['math', 'english'] as const) {
    const version = { id: 101, documentId: 467 }
    let currentReadyVersionId: number | null = 102
    let syncCalls = 0
    const locks: Array<[string, number]> = []
    const tx = {
      knowledgeDocumentVersion: { findUnique: async () => version },
      knowledgeDocument: { findUnique: async () => ({ currentReadyVersionId }) },
      $executeRawUnsafe: async (sql: string, id: number) => { locks.push([sql, id]) },
    }
    const service = new Grade9TeacherReviewableCourseSyncService({
      $transaction: async (work: any, options: any) => {
        assert.equal(options.isolationLevel, 'Serializable')
        return work(tx)
      },
    } as any, {} as any)
    service.syncInTransaction = async () => { syncCalls += 1; return { courseId: 78 } as any }
    const input = {
      knowledgeBaseId: subject === 'math' ? 70 : 73, actorId: 7, versionRef: 'document-version:467:1',
      source: { sha256: 'a'.repeat(64), grade: 9 as const, subject, volume: subject === 'math' ? 'upper' as const : 'all-in-one' as const },
    }
    await assert.rejects(service.sync(input), /回执版本不是当前 ready 版本/)
    assert.equal(syncCalls, 0)
    assert.deepEqual(locks, [
      ['SELECT pg_advisory_xact_lock($1)', version.documentId],
      ['SELECT "id" FROM rag."knowledge_documents" WHERE "id" = $1 FOR UPDATE', version.documentId],
    ])
    currentReadyVersionId = null
    await assert.rejects(service.sync(input), /回执版本不是当前 ready 版本/)
    assert.equal(syncCalls, 0)
    currentReadyVersionId = version.id
    await service.sync(input)
    assert.equal(syncCalls, 1)
  }
})

function harness() {
  let nextId = 1
  const courses: any[] = []
  const chapters: any[] = []
  const bindings: any[] = []
  const kb = { id: 80, gradeId: 8, subjectId: 2, textbookId: 2 }
  const versions = [
    {
      id: 101, versionRef: 'document-version:467:1', status: 'ready', document: { knowledgeBaseId: 80 },
      outlines: [{ id: 201, outlineRef: 'document-outline-version:document-version:467:1:1', chapterNo: 1, chapterLabel: '第一章', chapterTitle: '因式分解', sortOrder: 0, sourceText: '',
        sections: [
          { id: 301, sectionRef: 'document-section-version:document-outline-version:document-version:467:1:1:1', sectionNo: '1', sectionTitle: '因式分解', sortOrder: 0 },
          { id: 302, sectionRef: 'document-section-version:document-outline-version:document-version:467:1:1:2', sectionNo: '2', sectionTitle: '提公因式法', sortOrder: 1 },
        ] }],
    },
    {
      id: 102, versionRef: 'document-version:483:1', status: 'ready', document: { knowledgeBaseId: 80 },
      outlines: [{ id: 202, outlineRef: 'document-outline-version:document-version:483:1:99', chapterNo: 99, chapterLabel: '总复习题', chapterTitle: '', sortOrder: 9, sourceText: '', sections: [] }],
    },
  ]
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeBase: { findUnique: async () => kb },
    knowledgeDocumentVersion: { findMany: async ({ where }: any) => versions.filter(version => where.versionRef.in.includes(version.versionRef)) },
    course: {
      findFirst: async () => courses[0] ?? null,
      create: async ({ data }: any) => { const row = { id: nextId++, ...data }; courses.push(row); return row },
      update: async ({ where, data }: any) => Object.assign(courses.find(row => row.id === where.id), data),
    },
    chapter: {
      findMany: async ({ where }: any) => chapters.filter(row => row.courseId === where.courseId),
      create: async ({ data }: any) => { const row = { id: nextId++, parentId: null, ...data }; chapters.push(row); return row },
    },
  }
  const prisma: any = { $transaction: async (callback: any) => callback(tx) }
  const binding: any = {
    list: async (lessonId: number) => bindings.filter(command => command.lessonId === lessonId).map((command, index) => ({
      bindingRef: command.bindingRef || `binding:${index + 1}`,
      status: 'active', documentVersionRef: command.documentVersionRef, outlineVersionRef: command.outlineVersionRef, sectionVersionRef: command.sectionVersionRef,
    })),
    create: async (command: any) => { bindings.push({ ...command, bindingRef: `binding:${bindings.length + 1}` }); return { bindingRef: `binding:${bindings.length}` } },
    replace: async (bindingRef: string, command: any) => {
      const index = bindings.findIndex(binding => binding.bindingRef === bindingRef)
      bindings[index] = { ...command, bindingRef }
      return { bindingRef }
    },
  }
  return { service: new Grade8MathCourseBootstrap(prisma, binding), courses, chapters, bindings, versions }
}

test('whole-book bootstrap creates one course, one unit per outline, and binds every lesson to a ready source scope', async () => {
  const f = harness()
  const result = await f.service.run({
    knowledgeBaseId: 80,
    documentVersionRefs: ['document-version:467:1', 'document-version:483:1'],
    courseName: '八年级数学·鲁教版五四制（上下册）测试课程',
    actorId: 7,
  })

  assert.deepEqual(result, { courseId: 1, units: 2, lessons: 3, bindings: 3, status: 'published' })
  assert.equal(f.courses.length, 1)
  assert.equal(f.courses[0].defaultKnowledgeBaseId, 80)
  assert.equal(f.courses[0].status, 1)
  assert.equal(f.chapters.filter(row => row.type === 'unit').length, 2)
  assert.equal(f.chapters.filter(row => row.type === 'lesson').length, 3)
  assert.equal(f.bindings[0].sectionVersionRef.endsWith(':1'), true)
  assert.equal(f.bindings[2].sectionVersionRef, undefined)
  assert.equal(f.bindings[2].outlineVersionRef.endsWith(':99'), true)
})

test('bootstrap fails closed before creating a course when a requested generation is absent, non-ready, or belongs to another knowledge base', async () => {
  const f = harness()
  await assert.rejects(f.service.run({ knowledgeBaseId: 80, documentVersionRefs: ['document-version:467:1', 'document-version:999:1'], courseName: '测试课程', actorId: 7 }), { message: 'GRADE8_COURSE_SOURCE_SET_INVALID' })
  assert.equal(f.courses.length, 0)
})

test('a replacement textbook may bootstrap one ready document without pretending every course has an upper and lower volume', async () => {
  const f = harness()
  const result = await f.service.run({
    knowledgeBaseId: 80,
    documentVersionRefs: ['document-version:467:1'],
    courseName: '鲁教版五四制数学测试课程',
    actorId: 7,
  })

  assert.deepEqual(result, { courseId: 1, units: 1, lessons: 2, bindings: 2, status: 'published' })
  assert.equal(f.bindings.every(binding => binding.documentVersionRef === 'document-version:467:1'), true)
})

test('re-running the same bootstrap from another authorized administrator reuses matching bindings', async () => {
  const f = harness()
  const input = { knowledgeBaseId: 80, documentVersionRefs: ['document-version:467:1'], courseName: '鲁教版五四制数学测试课程', actorId: 7 }
  await f.service.run(input)
  await f.service.run({ ...input, actorId: 8 })
  assert.equal(f.courses.length, 1)
  assert.equal(f.bindings.length, 2)
})

test('an explicit replacement authorization updates each active lesson binding without adding an ambiguous second one', async () => {
  const f = harness()
  await f.service.run({ knowledgeBaseId: 80, documentVersionRefs: ['document-version:467:1'], courseName: '鲁教版五四制数学测试课程', actorId: 7 })
  f.versions.push({ ...structuredClone(f.versions[0]), id: 103, versionRef: 'document-version:467:2', outlines: structuredClone(f.versions[0].outlines).map((outline: any) => ({
    ...outline,
    outlineRef: outline.outlineRef.replace(':467:1:', ':467:2:'),
    sections: outline.sections.map((section: any) => ({ ...section, sectionRef: section.sectionRef.replace(':467:1:', ':467:2:') })),
  })) })
  await f.service.run({ knowledgeBaseId: 80, documentVersionRefs: ['document-version:467:2'], courseName: '鲁教版五四制数学测试课程', actorId: 7, replaceActiveBindings: true })
  assert.equal(f.bindings.length, 2)
  assert.equal(f.bindings.every(binding => binding.documentVersionRef === 'document-version:467:2'), true)
})

test('a normal textbook bootstrap refuses to replace an active binding implicitly', async () => {
  const f = harness()
  await f.service.run({ knowledgeBaseId: 80, documentVersionRefs: ['document-version:467:1'], courseName: '鲁教版五四制数学测试课程', actorId: 7 })
  f.versions.push({ ...structuredClone(f.versions[0]), id: 103, versionRef: 'document-version:467:2', outlines: structuredClone(f.versions[0].outlines).map((outline: any) => ({
    ...outline,
    outlineRef: outline.outlineRef.replace(':467:1:', ':467:2:'),
    sections: outline.sections.map((section: any) => ({ ...section, sectionRef: section.sectionRef.replace(':467:1:', ':467:2:') })),
  })) })
  await assert.rejects(
    f.service.run({ knowledgeBaseId: 80, documentVersionRefs: ['document-version:467:2'], courseName: '鲁教版五四制数学测试课程', actorId: 7 }),
    { message: 'GRADE8_COURSE_ACTIVE_BINDING_REPLACEMENT_REQUIRES_EXPLICIT_AUTHORIZATION' },
  )
  assert.equal(f.bindings.every(binding => binding.documentVersionRef === 'document-version:467:1'), true)
})

test('review-only candidate courses stay drafts and exclude explicitly marked supplementary outlines', async () => {
  const f = harness()
  const supplementaryOutline = f.versions[1].outlines[0]
  assert.ok('sourceText' in supplementaryOutline)
  supplementaryOutline.sourceText = '已审核金标准目录；非课程单元'
  const result = await f.service.run({
    knowledgeBaseId: 80,
    documentVersionRefs: ['document-version:467:1', 'document-version:483:1'],
    courseName: '八年级英语候选复核',
    actorId: 7,
    courseStatus: 0,
  })

  assert.equal(result.status, 'draft')
  assert.equal(result.units, 1)
  assert.equal(result.lessons, 2)
  assert.equal(f.courses[0].status, 0)
  assert.equal(isSupplementaryTextbookOutline({ sourceText: '已审核金标准目录；非课程单元' }), true)
  assert.equal(isSupplementaryTextbookOutline({ sourceText: '已审核金标准目录' }), false)
})
