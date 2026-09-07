import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LessonFixedQuestionBankService } from '../src/courses-admin/lesson-fixed-question-bank.service'

const LESSON_ID = 101
const KP_A = 11
const KP_B = 12
const ACTOR = 7

function generatedQuestions() {
  const choice = (n: number) => ({
    type: 'choice', title: `选择题${n}`, options: [
      { label: 'A', content: '甲' }, { label: 'B', content: '乙' }, { label: 'C', content: '丙' }, { label: 'D', content: '丁' },
    ], correctAnswer: 'A', analysis: `解析${n}`, difficulty: (n % 3) + 1 as 1 | 2 | 3,
  })
  const fill = (n: number) => ({ type: 'fill_blank', title: `填空题${n}`, options: [], correctAnswer: '答案', analysis: `解析${n}`, difficulty: 2 as 1 | 2 | 3 })
  const written = {
    type: 'written_response', title: '简答题', options: [], correctAnswer: '参考答案', analysis: '解析', difficulty: 2 as 1 | 2 | 3,
    content: { scoringRubric: [{ criterion: '步骤完整', points: 5 }, { criterion: '结论正确', points: 5 }] },
  }
  return [choice(1), choice(2), choice(3), choice(4), fill(5), fill(6), fill(7), written]
}

class FakeAi {
  calls = 0
  fail = false
  async completeJson() {
    this.calls += 1
    if (this.fail) throw new Error('model unavailable')
    return { content: JSON.stringify({ questions: generatedQuestions() }) }
  }
}

class FakePrisma {
  questions: any[] = []
  optionsByQuestion = new Map<number, any[]>()
  kpLinks: any[] = []
  reviewEvents: any[] = []
  auditLogs: any[] = []
  banks: any[] = []
  nextId = 1

  chapter = {
    findFirst: async ({ where }: any) => {
      if (where.id !== LESSON_ID || where.type !== 'lesson') return null
      return {
        id: LESSON_ID, title: '时分秒', content: '教材内容', lessonContent: { knowledgePoints: [{ title: '认识秒', content: '秒针走一小格是1秒' }] },
        course: { id: 21, name: '三年级数学', gradeId: 3, subjectId: 2, textbookId: 5, defaultKnowledgeBaseId: 9, defaultAiModelId: null },
      }
    },
  }

  knowledgePoint = {
    findMany: async ({ where }: any) => {
      if (where.chapterId !== LESSON_ID) return []
      return [
        { id: KP_A, name: '认识秒', description: '秒的认识' },
        { id: KP_B, name: '时间计算', description: null },
      ]
    },
  }

  questionBank = {
    findUnique: async ({ where }: any) => this.banks.find(bank => bank.courseId === where.courseId) ?? null,
    create: async ({ data }: any) => { const bank = { id: 900, ...data }; this.banks.push(bank); return bank },
    update: async ({ where, data }: any) => { const bank = this.banks.find(item => item.id === where.id); if (bank) Object.assign(bank, data); return bank },
  }

  question = {
    findMany: async ({ where }: any) => this.questions.filter(question =>
      (!where.chapterId || question.chapterId === where.chapterId)
      && (!where.knowledgePointId || question.knowledgePointId === where.knowledgePointId)
      && (!where.sourceRef?.in || where.sourceRef.in.includes(question.sourceRef))),
    findFirst: async ({ where }: any) => this.questions.find(question =>
      (!where.sourceRef || question.sourceRef === where.sourceRef)) ?? null,
    count: async ({ where }: any) => this.questions.filter(question => question.questionBankId === where.questionBankId).length,
    create: async ({ data }: any) => {
      const row = { id: this.nextId++, options: [], knowledgePoints: [], ...data }
      this.questions.push(row)
      return row
    },
  }

  questionOption = {
    createMany: async ({ data }: any) => {
      for (const option of data) {
        // mirror the prisma select used when reading questions back
        const selected = { label: option.label, content: option.content, isCorrect: option.isCorrect }
        const row = this.questions.find(question => question.id === option.questionId)
        if (row) row.options = [...(row.options ?? []), selected]
        this.optionsByQuestion.set(option.questionId, [...(this.optionsByQuestion.get(option.questionId) ?? []), selected])
      }
    },
  }

  questionKnowledgePoint = { create: async ({ data }: any) => { this.kpLinks.push(data) } }
  courseContentScopeBinding = { findMany: async () => [{ bindingRef: 'course-content-binding:9a5e01a8-2b8f-4b95-aabf-112233445566' }] }
  class = { findMany: async () => [{ id: 5 }] }
  questionReviewEvent = { create: async ({ data }: any) => { this.reviewEvents.push(data) } }
  auditLog = { create: async ({ data }: any) => { this.auditLogs.push(data) } }

  $transaction(fn: (tx: any) => Promise<unknown>) {
    return fn(this)
  }
}

function makeService() {
  const prisma = new FakePrisma()
  const ai = new FakeAi()
  const scopes = { authorizePlacementScope: async () => ({}) }
  const service = new LessonFixedQuestionBankService(prisma as never, ai as never, scopes as never)
  return { prisma, ai, service }
}

test('生成固定题库：每个知识点 8 题基线、已审核、published_ready，并带幂等回执', async () => {
  const { prisma, service } = makeService()
  const result = await service.generate({ lessonId: LESSON_ID, actorId: ACTOR, idempotencyKey: 'key-1' })

  assert.equal(result.ready, true)
  assert.deepEqual(result.results.map(item => item.name), ['认识秒', '时间计算'])
  assert.ok(result.results.every(item => item.generated === 8 && item.replayed === 0))
  assert.equal(prisma.questions.length, 16)
  for (const question of prisma.questions) {
    assert.equal(question.reviewStatus, 'approved')
    assert.equal(question.authoringState, 'published_ready')
    assert.equal(question.status, 1)
    assert.ok(question.sourceRef.startsWith('lesson-fixed-bank:'))
    assert.match(question.contentHash, /^[a-f0-9]{64}$/)
    assert.equal(question.sourceLabel, '课时固定题库·时分秒')
  }
  const types = prisma.questions.filter(question => question.knowledgePointId === KP_A).map(question => question.type)
  assert.deepEqual(types, ['choice', 'choice', 'choice', 'choice', 'fill_blank', 'fill_blank', 'fill_blank', 'written_response'])
  assert.equal(prisma.reviewEvents.length, 16)
  assert.equal(prisma.auditLogs.length, 1)
})

test('同一 Idempotency-Key 重试只回放，不重复新增题目', async () => {
  const { prisma, ai, service } = makeService()
  await service.generate({ lessonId: LESSON_ID, actorId: ACTOR, idempotencyKey: 'key-1' })
  const retry = await service.generate({ lessonId: LESSON_ID, actorId: ACTOR, idempotencyKey: 'key-1' })

  assert.equal(prisma.questions.length, 16)
  assert.equal(ai.calls, 2)
  assert.ok(retry.results.every(item => item.generated === 0 && item.replayed === 8))
})

test('生成失败时不留下半套题目', async () => {
  const { prisma, ai, service } = makeService()
  ai.fail = true
  const result = await service.generate({ lessonId: LESSON_ID, actorId: ACTOR, idempotencyKey: 'key-2' })

  assert.equal(prisma.questions.length, 0)
  assert.ok(result.results.every(item => item.generated === 0 && item.error))
  assert.equal(result.ready, false)
})

test('status 按可用题量计算缺口', async () => {
  const { service } = makeService()
  const empty = await service.status(LESSON_ID)
  assert.equal(empty.ready, false)
  assert.deepEqual(empty.knowledgePoints.map(point => point.missing.length), [8, 8])

  await service.generate({ lessonId: LESSON_ID, actorId: ACTOR, idempotencyKey: 'key-1' })
  const ready = await service.status(LESSON_ID)
  assert.equal(ready.ready, true)
  for (const point of ready.knowledgePoints) {
    assert.deepEqual(point.available, { choice: 4, fill_blank: 3, written_response: 1 })
  }
})
