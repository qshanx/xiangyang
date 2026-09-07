import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LessonFiveStepProgressHandler } from '../src/learning-core/five-step/implementation/lesson-five-step-progress-handler'
import type {
  CompletedAssessmentEvidence,
  LessonFiveStepTransaction,
  StoredFiveStepEvent,
  StoredFiveStepLearning,
} from '../src/learning-core/five-step/implementation/lesson-five-step-store.port'

const LEARNER = 8
const LESSON = 101
const COURSE = 21
const KP = 11

class MemoryStore {
  learnings: StoredFiveStepLearning[] = []
  events: StoredFiveStepEvent[] = []
  nextLearningId = 1
  nextEventId = 1
  conversation: { lessonId: number; knowledgePointId: number | null; chatSessionId: number; chatTotalMessages: number; updatedAt: Date } | null = null
  preClass: CompletedAssessmentEvidence | null = null
  postClass: CompletedAssessmentEvidence | null = null
  relationEvents: Array<{ knowledgePointId: number; relationIndex: number; correct: boolean }> = []
  knowledgePointIds = [KP]
  unresolved: number[] = []
  reflection = false
  latestCompletedRound: number | null = null

  injectRelations(attempts: Array<{ knowledgePointId: number; relationIndex: number; correct: boolean }>) {
    for (const attempt of attempts) {
      this.events.push({ id: this.nextEventId++, lessonFiveStepLearningId: this.learnings[0]?.id ?? 1, revision: 0, step: 2, transition: 'relation_attempt', assessmentRef: null, summary: { ...attempt }, occurredAt: new Date() })
    }
    const hasSnapshot = this.events.some(event => event.transition === 'relations_snapshot')
    if (!hasSnapshot) {
      this.events.unshift({ id: this.nextEventId++, lessonFiveStepLearningId: this.learnings[0]?.id ?? 1, revision: 0, step: 2, transition: 'relations_snapshot', assessmentRef: null, summary: { relations: [] }, occurredAt: new Date() })
    }
  }
  distribution: Record<string, number> = { choice: 4, fill_blank: 3, written_response: 1 }

  tx = {
    findLesson: async () => ({ id: LESSON, title: '时分秒', courseId: COURSE }),
    listKnowledgePointIds: async () => this.knowledgePointIds,
    findLatestLearning: async () => this.learnings.length ? this.learnings[this.learnings.length - 1] : null,
    countAttempts: async () => this.learnings.length,
    createLearning: async (input: any) => {
      const row: StoredFiveStepLearning = { id: this.nextLearningId++, ...input, state: 'active', currentStep: 1, revision: 1, lastTransitionAt: new Date(), completedAt: null }
      this.learnings.push(row)
      return row
    },
    updateLearning: async (input: any) => {
      const row = this.learnings.find(item => item.id === input.id)
      if (!row) throw new Error('learning missing')
      Object.assign(row, input)
    },
    findEvents: async ({ learningId }: any) => this.events.filter(event => event.lessonFiveStepLearningId === learningId),
    insertEvent: async (input: any) => {
      if (input.transition === 'relation_attempt') this.relationEvents.push(input.summary)
      const row: StoredFiveStepEvent = { id: this.nextEventId++, occurredAt: new Date(), assessmentRef: null, summary: null, ...input }
      this.events.push(row)
      return row
    },
    findPreviousLearningConversation: async () => this.conversation,
    findCompletedAssessment: async ({ kind }: any) => kind === 'pre_class' ? this.preClass : this.postClass,
    findLatestCompletedLessonRound: async () => this.latestCompletedRound,
    findUnresolvedWrongQuestions: async ({ questionIds }: any) => questionIds.map((questionId: number) => ({ questionId, resolved: !this.unresolved.includes(questionId) })),
    hasLessonReflection: async () => this.reflection,
    questionTypeDistribution: async () => this.distribution,
  } as LessonFiveStepTransaction

  transaction<T>(work: (tx: LessonFiveStepTransaction) => Promise<T>) {
    return work(this.tx)
  }
}

function makeHandler() {
  const store = new MemoryStore()
  return { store, handler: new LessonFiveStepProgressHandler(store) }
}

function completedAssessment(overrides: Partial<CompletedAssessmentEvidence['outcome']> = {}): CompletedAssessmentEvidence {
  return {
    assessmentRef: 'learning-assessment:abc',
    knowledgePointId: KP,
    learningRoundId: null,
    questionRefs: ['question:1', 'question:2'],
    outcome: { objectiveScore: '2/3', writtenReviewRequired: false, items: [{ questionRef: 'question:1', status: 'correct' }, { questionRef: 'question:2', status: 'incorrect' }], ...overrides },
  }
}

test('首次学习：无历史会话时可标记第一步不适用并进入引导学习', async () => {
  const { handler } = makeHandler()
  const view = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  assert.equal(view.currentStep, 1)
  assert.equal(view.preClassReason, 'first_learning')
  assert.equal(view.steps[0].status, 'in_progress')

  const after = await handler.markPreClassNotApplicable({ learnerId: LEARNER, lessonId: LESSON, expectedRevision: view.revision })
  assert.equal(after.currentStep, 2)
  assert.equal(after.steps[0].status, 'not_applicable')
})

test('存在历史学习会话时不允许标记第一步不适用', async () => {
  const { store, handler } = makeHandler()
  store.conversation = { lessonId: 99, knowledgePointId: KP, chatSessionId: 77, chatTotalMessages: 6, updatedAt: new Date() }
  const view = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  await assert.rejects(
    () => handler.markPreClassNotApplicable({ learnerId: LEARNER, lessonId: LESSON, expectedRevision: view.revision }),
    /历史学习对话/,
  )
})

test('课前小测未完成不能完成第一步；完成后进入第二步', async () => {
  const { store, handler } = makeHandler()
  store.conversation = { lessonId: 99, knowledgePointId: KP, chatSessionId: 77, chatTotalMessages: 6, updatedAt: new Date() }
  let view = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  await assert.rejects(() => handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 1, expectedRevision: view.revision }), /课前小测尚未完成/)

  store.preClass = completedAssessment()
  view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 1, expectedRevision: view.revision })
  assert.equal(view.currentStep, 2)
  assert.equal(view.steps[0].status, 'completed')
})

test('越步请求被拒绝', async () => {
  const { store, handler } = makeHandler()
  store.conversation = { lessonId: 99, knowledgePointId: KP, chatSessionId: 77, chatTotalMessages: 6, updatedAt: new Date() }
  const view = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  await assert.rejects(() => handler.enter({ learnerId: LEARNER, lessonId: LESSON, step: 3, expectedRevision: view.revision }), /不能跳过/)
  await assert.rejects(() => handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 4, expectedRevision: view.revision }), /不能跳过/)
})

test('乐观并发：revision 不匹配时拒绝并提示刷新', async () => {
  const { handler } = makeHandler()
  await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  await assert.rejects(
    () => handler.markPreClassNotApplicable({ learnerId: LEARNER, lessonId: LESSON, expectedRevision: 99 }),
    /请刷新后重试/,
  )
})

test('引导学习需先有关系快照且每个知识点连续答对两个关键关系', async () => {
  const { store, handler } = makeHandler()
  store.knowledgePointIds = [11, 12]
  store.conversation = { lessonId: 99, knowledgePointId: KP, chatSessionId: 77, chatTotalMessages: 6, updatedAt: new Date() }
  store.preClass = completedAssessment()
  let view = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 1, expectedRevision: view.revision })
  await assert.rejects(() => handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 2, expectedRevision: view.revision }), /引导学习/)

  // relation events recorded for both KPs; KP 11 pairs correctly, KP 12 does not
  const events = store.events
  void events
  store.injectRelations([
    { knowledgePointId: 11, relationIndex: 0, correct: true },
    { knowledgePointId: 11, relationIndex: 1, correct: true },
    { knowledgePointId: 12, relationIndex: 0, correct: false },
    { knowledgePointId: 12, relationIndex: 1, correct: true },
  ])
  await assert.rejects(() => handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 2, expectedRevision: view.revision }), /全部知识点/)

  store.injectRelations([
    { knowledgePointId: 12, relationIndex: 0, correct: true },
    { knowledgePointId: 12, relationIndex: 1, correct: true },
  ])
  view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 2, expectedRevision: view.revision })
  assert.equal(view.currentStep, 3)
})

test('课后小测：简答待判定与错题未订正都会阻断第五步', async () => {
  const { store, handler } = makeHandler()
  store.conversation = { lessonId: 99, knowledgePointId: KP, chatSessionId: 77, chatTotalMessages: 6, updatedAt: new Date() }
  store.preClass = completedAssessment()
  let view = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 1, expectedRevision: view.revision })
  store.injectRelations(store.knowledgePointIds.flatMap(id => [{ knowledgePointId: id, relationIndex: 0, correct: true }, { knowledgePointId: id, relationIndex: 1, correct: true }]))
  for (const step of [2, 3]) {
    view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step, expectedRevision: view.revision })
  }

  await assert.rejects(() => handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 4, expectedRevision: view.revision }), /课后小测尚未完成/)

  store.postClass = completedAssessment({ writtenReviewRequired: true })
  await assert.rejects(() => handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 4, expectedRevision: view.revision }), /待判定/)

  store.postClass = completedAssessment()
  store.unresolved = [2]
  await assert.rejects(() => handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 4, expectedRevision: view.revision }), /订正/)

  store.unresolved = []
  view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 4, expectedRevision: view.revision })
  assert.equal(view.currentStep, 5)
})

test('反思保存成功后第五步完成并落完成时间', async () => {
  const { store, handler } = makeHandler()
  store.conversation = { lessonId: 99, knowledgePointId: KP, chatSessionId: 77, chatTotalMessages: 6, updatedAt: new Date() }
  store.preClass = completedAssessment()
  store.postClass = completedAssessment({ items: [{ questionRef: 'question:1', status: 'correct' }] })
  let view = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 1, expectedRevision: view.revision })
  store.injectRelations(store.knowledgePointIds.flatMap(id => [{ knowledgePointId: id, relationIndex: 0, correct: true }, { knowledgePointId: id, relationIndex: 1, correct: true }]))
  for (const step of [2, 3, 4]) {
    view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step, expectedRevision: view.revision })
  }
  await assert.rejects(() => handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 5, expectedRevision: view.revision }), /反思卡/)

  store.reflection = true
  view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 5, expectedRevision: view.revision })
  assert.equal(view.state, 'completed')
  assert.ok(view.completedAt)
})

test('刷新/重登录后 read 恢复同一轮进度，不重复建轮', async () => {
  const { store, handler } = makeHandler()
  store.conversation = { lessonId: 99, knowledgePointId: KP, chatSessionId: 77, chatTotalMessages: 6, updatedAt: new Date() }
  store.preClass = completedAssessment()
  const first = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 1, expectedRevision: first.revision })
  const second = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  assert.equal(second.attempt, first.attempt)
  assert.equal(second.currentStep, 2)
  assert.equal(store.learnings.length, 1)
})

test('安全投影只暴露步骤与摘要，不含私有对话或原始作答', async () => {
  const { store, handler } = makeHandler()
  store.conversation = { lessonId: 99, knowledgePointId: KP, chatSessionId: 77, chatTotalMessages: 6, updatedAt: new Date() }
  store.preClass = completedAssessment()
  store.postClass = completedAssessment({ items: [{ questionRef: 'question:1', status: 'correct' }] })
  store.reflection = true
  store.latestCompletedRound = 55
  let view = await handler.read({ learnerId: LEARNER, lessonId: LESSON })
  view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step: 1, expectedRevision: view.revision })
  store.injectRelations(store.knowledgePointIds.flatMap(id => [
    { knowledgePointId: id, relationIndex: 0, correct: true },
    { knowledgePointId: id, relationIndex: 1, correct: true },
  ]))
  for (const step of [2, 3, 4, 5]) {
    view = await handler.completeStep({ learnerId: LEARNER, lessonId: LESSON, step, expectedRevision: view.revision })
  }
  const projection = await handler.readSafeProjection({ learnerId: LEARNER, lessonId: LESSON })
  assert.equal(projection.state, 'completed')
  assert.equal(projection.nextAction, '本课学习已完成')
  assert.equal(projection.preClass.objectiveScore, '2/3')
  assert.equal(projection.postClass.objectiveScore, '2/3')
  assert.equal(projection.postClass.pendingRubricReview, false)
  const serialized = JSON.stringify(projection)
  for (const forbidden of ['answer', 'dialog', 'chat', 'question:', 'analysis']) {
    assert.ok(!serialized.includes(forbidden), `projection must not leak ${forbidden}`)
  }
})
