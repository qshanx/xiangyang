import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { SpacedRetestQuestionHandler } from '../src/learning-core/implementation/spaced-retest-question-handler'
import { PrismaSpacedRetestQuestionSource } from '../src/learning-core/adapters/prisma/prisma-spaced-retest-question-source'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'

const query = {
  view: 'spaced_retest_questions' as const,
  actor: { actorId: 'student:8', role: 'student' as const },
  context: { requestId: 'read-retest', correlationId: 'cycle-8', occurredAt: '2026-08-29T09:00:00.000Z' },
  lessonRef: 'lesson:41', taskRef: 'daily-task:77', cycleRef: 'learning-evidence:21',
}

function evidence(): any {
  const schedule = { evidenceRef: 'learning-evidence:22', behaviorType: 'retest_scheduled',
    contentRefs: ['lesson:41'], knowledgePointRefs: ['knowledge-point:12'], correlationId: 'cycle-8',
    causationId: 'learning-evidence:21', evidence: { refs: ['learning-evidence:21'] },
    result: { status: 'completed', earliestAt: '2026-08-27T00:00:00.000Z', latestAt: '2026-08-31T23:59:59.999Z' } }
  const mastery = { evidenceRef: 'learning-evidence:21', behaviorType: 'teachback_submitted',
    contentRefs: ['lesson:41'], knowledgePointRefs: ['knowledge-point:12'], correlationId: 'cycle-8',
    evidence: { refs: ['micro-assessment:41:1'] }, result: { status: 'completed', correct: true, score: 100 } }
  const assessment = { evidenceRef: 'learning-evidence:20', behaviorType: 'practice_submitted',
    contentRefs: ['lesson:41'], knowledgePointRefs: ['knowledge-point:12'], correlationId: 'cycle-8',
    evidence: { refs: ['question:1', 'question:2', 'question:3'] }, result: { status: 'completed', correct: true, score: 100 } }
  return { query: async (input: any) => ({ records: input.behaviorTypes[0] === 'retest_scheduled' ? [schedule]
    : input.behaviorTypes[0] === 'teachback_submitted' ? [mastery] : [assessment] }) }
}

test('间隔复测读侧只投影当前 cycle 的三道无答案题目', async () => {
  const source: any = {
    assertPendingTask: async (input: any) => assert.deepEqual(input, { learnerRef: 'student:8', taskRef: 'daily-task:77', cycleRef: 'learning-evidence:21' }),
    loadQuestions: async input => {
      assert.deepEqual(input.questionRefs, ['question:1', 'question:2', 'question:3'])
      return [1, 2, 3].map(id => ({ questionRef: `question:${id}`, type: 'choice', stem: `第 ${id} 题`, options: [{ label: 'A', content: '选项' }] }))
    },
  }
  const projection = await new SpacedRetestQuestionHandler(evidence(), source).read(query)
  assert.equal(projection.questions.length, 3)
  assert.equal(JSON.stringify(projection).includes('correctAnswer'), false)
  assert.equal(JSON.stringify(projection).includes('analysis'), false)
})

test('Prisma 复测题 source 锁定 task/cycle/learner，且 select 不读取答案字段', async () => {
  let taskWhere: any
  let questionArgs: any
  const source = new PrismaSpacedRetestQuestionSource({
    studyTasksDaily: { findFirst: async ({ where }: any) => { taskWhere = where; return { id: 77 } } },
    question: { findMany: async (args: any) => { questionArgs = args; return [1, 2, 3].map(id => ({ id, type: 'choice', title: `题${id}`, knowledgePointId: 12, knowledgePoints: [], options: [{ label: 'A', content: '选项' }] })) } },
  } as any)
  await source.assertPendingTask({ learnerRef: 'student:8', taskRef: 'daily-task:77', cycleRef: 'learning-evidence:21' })
  const questions = await source.loadQuestions({ lessonRef: 'lesson:41', questionRefs: ['question:1', 'question:2', 'question:3'], knowledgePointRefs: ['knowledge-point:12'] })
  assert.deepEqual(taskWhere, { id: 77, userId: 8, sourceType: 'spaced_retest', sourceId: 21, status: 'pending' })
  assert.equal(questions.length, 3)
  assert.equal(JSON.stringify(questionArgs.select).includes('correctAnswer'), false)
  assert.equal(JSON.stringify(questionArgs.select).includes('analysis'), false)
})

test('任务不再 pending 或 cycle 题目不足时失败关闭', async () => {
  const unavailable = new SpacedRetestQuestionHandler(evidence(), {
    assertPendingTask: async () => { throw new LearningCoreError('not_found', '当前间隔复测任务不存在或不可读取') },
    loadQuestions: async () => [],
  })
  await assert.rejects(unavailable.read(query), (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found')
})

test('InMemory LearningUnit 通过同一 public read seam 委托复测题目投影', async () => {
  const expected = { view: 'spaced_retest_questions' as const, lessonRef: 'lesson:41', taskRef: 'daily-task:77', cycleRef: 'learning-evidence:21', questions: [] }
  const unit = new InMemoryLearningUnit({ content: 'unused' }, {
    spacedRetestQuestions: { read: async input => {
      assert.deepEqual(input, query)
      return expected
    } },
  })
  assert.deepEqual(await unit.read(query), expected)
})
