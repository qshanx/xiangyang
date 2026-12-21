import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PrismaLearningProjects } from '../src/learning-core/implementation/learning-projects'
import { TutorConversationHandler } from '../src/learning-core/implementation/tutor-conversation-handler'
import { coachTextbookCandidates } from '../src/learning-core/implementation/coach-default-textbook'
import type { AvailableLearningMaterial, LearnerMaterialCatalogQuery } from '../src/learning-core/content/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1'

function book(id: number, title: string, overrides: Partial<AvailableLearningMaterial> = {}): AvailableLearningMaterial {
  return { contentRef: `knowledge-base:${id}`, title, grade: '七年级', subject: '数学', isTextbook: true,
    isPublished: true, studentUsable: true, indexMode: 'versioned_vector', textbook: null, version: null,
    availableDocumentCount: 1, documentStats: { total: 1, pass: 1, warn: 0, fail: 0, unassessed: 0 },
    chunkStats: { total: 5 }, description: null, ...overrides }
}

const upper = book(1, '七年级上册数学人教版')
const lower = book(2, '七年级下册数学人教版')
const other = book(3, '八年级上册数学鲁教版', { grade: '八年级' })
const english = book(4, '七年级上册英语鲁教版', { subject: '英语' })
const initial = { type: 'create_tutor_conversation' as const, actor: { actorId: 'student:85', role: 'student' as const },
  context: { requestId: 'req', correlationId: 'corr', idempotencyKey: 'create', occurredAt: '2026-12-03T00:00:00.000Z' },
  subject: '', grade: '八年级', initialTextbookQuestion: '我想学三角形的三边关系' }

function createHandler(materials: AvailableLearningMaterial[], previous: string | null = null, grade: string | null = '七年级') {
  const calls = { catalogs: 0, profiles: 0, creations: 0 }
  const queries: LearnerMaterialCatalogQuery[] = []
  const learnerId = 85
  let session: any
  const handler = new TutorConversationHandler({
    studentProfile: { findUnique: async (args: any) => { calls.profiles++; assert.equal(args.where.userId, learnerId); return { grade: grade && { id: 17, name: grade } } } },
    chatSession: {
      findFirst: async ({ where }: any) => {
        assert.equal(where.userId, learnerId)
        if (where.id === 42) return { ...session, _count: { messages: 0 } }
        assert.equal(where.subject, '数学')
        return { selectedKbIds: previous }
      },
      create: async ({ data }: any) => {
        calls.creations++
        const now = new Date()
        session = { ...data, id: 42, totalMessages: 0, totalTokens: 0, status: 1, startedAt: now, updatedAt: now, createdAt: now, endedAt: null, selectedModel: null }
        return session
      },
      updateMany: async ({ where, data }: any) => {
        assert.equal(where.selectedKbIds, session.selectedKbIds)
        session = { ...session, ...data }
        return { count: 1 }
      },
    },
    aiModel: { findFirst: async () => ({ id: 1 }) },
  } as any, undefined, undefined, {
    filterActiveAccessible: async input => { assert.equal(input.actorRef, 'student:85'); return input.knowledgeBaseRefs as Array<`knowledge-base:${number}`> },
  }, undefined, { listAvailableForLearner: async (query: LearnerMaterialCatalogQuery) => {
    queries.push(query)
    const { requesterRef, includePreparing, gradeRef } = query
    if (includePreparing) assert.equal(gradeRef, 'grade:17')
    calls.catalogs++; assert.equal(requesterRef, 'student:85'); return { materials }
  } } as any)
  return { handler, calls, queries }
}

test('a first question uses the enrolled grade, ready textbook, and canonical selected IDs', async () => {
  const { handler, calls } = createHandler([upper, other, english, book(5, '七上数学', { isPublished: false }), book(6, '资料', { isTextbook: false })])
  const result = await handler.create(initial)
  assert.equal(result.selectedKbIds, '[1]')
  assert.equal(result.grade, '七年级')
  assert.equal(result.subject, '数学')
  assert.deepEqual(calls, { catalogs: 1, profiles: 1, creations: 1 })
})

test('explicit selection and deselection win and do not read the profile', async () => {
  const { handler, calls, queries } = createHandler([upper, english])
  assert.equal((await handler.create({ ...initial, knowledgeBaseRefs: [] })).selectedKbIds, '[]')
  assert.equal((await handler.create({ ...initial, knowledgeBaseRefs: ['knowledge-base:4'] })).selectedKbIds, '[4]')
  assert.equal((await handler.create({ ...initial, knowledgeBaseRefs: [upper.contentRef, english.contentRef] })).subject, '跨学科')
  assert.deepEqual(queries.at(-1), { requesterRef: 'student:85' })
  assert.equal(calls.profiles, 0)
})

test('explicit creation and an empty-session switch check only the selected book and reject a withdrawn selection', async () => {
  const materials = [upper, english]
  const { handler, queries } = createHandler(materials)
  const created = await handler.create({ ...initial, knowledgeBaseRefs: [english.contentRef] })
  assert.equal(created.subject, '英语')
  const change = { type: 'update_tutor_conversation_context' as const, actor: initial.actor, context: initial.context,
    conversationRef: created.conversationRef, knowledgeBaseRefs: [upper.contentRef] }
  const switched = await handler.updateContext(change)
  assert.equal(switched.selectedKbIds, '[1]')
  assert.equal(switched.subject, '数学')
  materials.pop()
  await assert.rejects(handler.updateContext({ ...change, knowledgeBaseRefs: [english.contentRef] }), /教材已不可用/)
  assert.deepEqual(queries, [english, upper, english].map(({ contentRef }) => ({ requesterRef: 'student:85', contentRef })))
})

test('a choice between editions reuses only an accessible matching last book, otherwise asks before creating', async () => {
  for (const previous of [null, '[3]', '[1,2]', 'invalid']) {
    const { handler, calls } = createHandler([upper, lower, other], previous)
    await assert.rejects(handler.create(initial), (e: unknown) => e instanceof LearningCoreError && e.code === 'textbook_selection_required')
    assert.equal(calls.creations, 0)
  }
  const { handler } = createHandler([upper, lower, other], '[2]')
  assert.equal((await handler.create(initial)).selectedKbIds, '[2]')
})

test('semester, explicit publisher and subject, mismatching grade, ordinary conversation and preparing-only selections', async () => {
  const all = [upper, lower, other, english]
  const select = (input: string) => coachTextbookCandidates(all, '七年级', input, '').map(b => b.contentRef)
  assert.deepEqual(select('七下数学三角形'), ['knowledge-base:2'])
  assert.deepEqual(select('英语 Unit 1 Section A'), ['knowledge-base:4'])
  assert.deepEqual(select('七上数学鲁教版'), [])
  assert.deepEqual(select('八上数学的斜边'), [])
  assert.deepEqual(select('数学和英语'), [])
  assert.deepEqual(select('你好，我有点紧张'), [])
  assert.deepEqual(select('平移和比较级有什么共同点'), [])
  const { handler, calls } = createHandler([{ ...upper, studentUsable: false }], null)
  await assert.rejects(handler.create(initial), /准备中/)
  assert.equal(calls.creations, 0)
  assert.equal((await createHandler(all, null, null).handler.create(initial)).selectedKbIds, '[]')
  await assert.rejects(createHandler([english]).handler.create({ ...initial, initialTextbookQuestion: '我想按教材学三角形' }), /没有匹配/)
  await assert.rejects(createHandler(all, null, null).handler.create({ ...initial, initialTextbookQuestion: '我想用课本学三角形' }), /先选择/)
})

test('opening a saved project and creating a conversation follows its available same-edition replacement', async () => {
  const formal = { id: 27, name: '七年级上册英语鲁教版', gradeId: 17, subjectId: 7, textbookId: 4, version: '2024' }
  const historical = { ...formal, id: 94, name: formal.name + '（历史资料）',
    description: '历史资料隔离库；来源知识库#27。仅保留旧版文件，当前教材请使用同名教材知识库。' }
  const saved = { id: 39, name: '七年级英语', kbIds: [94], requirements: '按照课文讲解', version: 4 }
  let materials = [book(27, formal.name, { subject: '英语' })]
  const catalog = { listAvailableForLearner: async () => ({ materials }) } as any
  const projects = new PrismaLearningProjects({
    studentLearningProject: {
      findMany: async ({ where }: any) => where.userId === 85 ? [saved] : [],
      findFirst: async ({ where }: any) => where.userId === 85 && where.id === saved.id ? saved : null,
    },
    knowledgeBase: { findMany: async ({ where }: any) =>
      (where.name ? [historical] : [formal]).filter(row => where.id.in.includes(row.id)) },
  } as any, catalog)
  const handler = new TutorConversationHandler({
    aiModel: { findFirst: async () => ({ id: 1 }) },
    chatSession: { create: async ({ data }: any) => {
      const now = new Date()
      return { ...data, id: 133, totalMessages: 0, totalTokens: 0, status: 1, startedAt: now, updatedAt: now,
        createdAt: now, endedAt: null, selectedModel: null }
    } },
  } as any, undefined, undefined, {
    filterActiveAccessible: async input => input.knowledgeBaseRefs as Array<`knowledge-base:${number}`>,
  }, projects, catalog)
  const command = { ...initial, learningProjectId: 39, learningProjectVersion: 4 }
  assert.deepEqual((await projects.list(85))[0].kbIds, [27])
  assert.equal((await handler.create(command)).selectedKbIds, '[27]')
  assert.equal((await handler.create({ ...command, knowledgeBaseRefs: ['knowledge-base:94'] })).selectedKbIds, '[27]')
  assert.equal((await handler.create({ ...command, knowledgeBaseRefs: [] })).selectedKbIds, '[]')
  assert.deepEqual((await projects.list(85))[0].kbIds, [27])
  assert.deepEqual(saved.kbIds, [94])
  assert.deepEqual(await projects.list(86), [])

  formal.version = '2025'
  await assert.rejects(handler.create(command), /教材已不可用/)
  formal.version = '2024'
  materials = []
  await assert.rejects(handler.create(command), /教材已不可用/)
  materials = [book(94, historical.name)]
  assert.equal((await handler.create(command)).selectedKbIds, '[94]')
})
