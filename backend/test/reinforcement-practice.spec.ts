import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  InsightPlanCandidateSource,
  PrismaReinforcementScopeReader,
} from '../src/learning-core/plan/adapters/prisma/prisma-insight-plan-candidate'
import { ReinforcementPracticeHandler } from '../src/learning-core/implementation/reinforcement-practice-handler'
import { PrismaReinforcementPracticeSource } from '../src/learning-core/adapters/prisma/prisma-reinforcement-practice-source'

test('未掌握候选只在权威 evidence 可解析到课时和三题 scope 时生成强化目标', async () => {
  const calls: unknown[] = []
  const source = new InsightPlanCandidateSource(
    {
      snapshot: async () => ({
        learnerRef: 'student:8', knowledgePoints: [{
          knowledgePointRef: 'knowledge-point:5', stage: 'needs_reinforcement',
          evidenceCount: 2, lastObservedAt: '2026-08-26T02:00:00.000Z',
        }],
      }),
    } as any,
    { namesOf: async () => new Map([['knowledge-point:5', '分数乘法']]) },
    {
      resolve: async (request: unknown) => {
        calls.push(request)
        return [{
          knowledgePointRef: 'knowledge-point:5', lessonRef: 'lesson:12',
          questionRefs: ['question:31', 'question:32', 'question:33'],
        }]
      },
    },
  )

  const candidates = await source.collect({
    learnerRef: 'student:8', localDate: '2026-08-26', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-25T16:00:00.000Z',
    dayEndAt: '2026-08-26T16:00:00.000Z', now: '2026-08-26T02:00:00.000Z',
  })

  assert.deepEqual(calls, [{ learnerRef: 'student:8', knowledgePointRefs: ['knowledge-point:5'] }])
  assert.equal(candidates.length, 1)
  assert.deepEqual(candidates[0].action, {
    kind: 'commit_plan_item',
    target: {
      kind: 'reinforcement_practice', lessonRef: 'lesson:12',
      knowledgePointRef: 'knowledge-point:5', questionRefs: ['question:31', 'question:32', 'question:33'],
    },
  })
})

test('未掌握候选在缺少权威 scope 时省略，不产生可提交的悬空任务', async () => {
  const source = new InsightPlanCandidateSource(
    { snapshot: async () => ({ knowledgePoints: [{
      knowledgePointRef: 'knowledge-point:5', stage: 'needs_reinforcement', evidenceCount: 1, lastObservedAt: null,
    }] }) } as any,
    { namesOf: async () => new Map() },
    { resolve: async () => [] },
  )
  assert.deepEqual(await source.collect({
    learnerRef: 'student:8', localDate: '2026-08-26', timezone: 'Asia/Shanghai', dayStartAt: '2026-08-25T16:00:00.000Z',
    dayEndAt: '2026-08-26T16:00:00.000Z', now: '2026-08-26T02:00:00.000Z',
  }), [])
})

test('强化练习公共 seam 只投影计划任务绑定的三题，并在练习事实后完成显式任务', async () => {
  const completed: any[] = []
  const handler = new ReinforcementPracticeHandler(
    {
      loadTaskScope: async () => ({
        lessonRef: 'lesson:12', knowledgePointRef: 'knowledge-point:5',
        questionRefs: ['question:31', 'question:32', 'question:33'],
      }),
      loadQuestions: async () => [{
        questionRef: 'question:31', type: 'choice', stem: '1/2 × 2 = ?', options: [{ label: 'A', content: '1' }],
      }, {
        questionRef: 'question:32', type: 'choice', stem: '第二题', options: [{ label: 'A', content: '1' }],
      }, {
        questionRef: 'question:33', type: 'choice', stem: '第三题', options: [{ label: 'A', content: '1' }],
      }],
    },
    { grade: async () => ({ items: ['question:31', 'question:32', 'question:33'].map(questionRef => ({ questionRef, correct: true })), knowledgePointRefs: ['knowledge-point:5'] }) },
    { record: async () => ({ wrongQuestionRefs: [], evidenceRefs: ['learning-evidence:41'] }) },
    { dispatch: async (command: any) => { completed.push(command); return {
      taskRef: command.taskRef, learnerRef: 'student:8', correlationId: 'corr', stateVersion: 1,
      status: 'completed', completedAt: '2026-08-26T03:00:00.000Z', evidenceRefs: ['learning-evidence:42'],
    } } } as any,
    { findReplay: async () => undefined },
  )
  const context = { requestId: 'req', idempotencyKey: 'idem', correlationId: 'corr', occurredAt: '2026-08-26T03:00:00.000Z' }
  const query = {
    view: 'reinforcement_practice_questions' as const, actor: { actorId: 'student:8', role: 'student' as const },
    context, lessonRef: 'lesson:12', taskRef: 'daily-task:9', knowledgePointRef: 'knowledge-point:5',
  }
  const projection = await handler.read(query)
  assert.deepEqual(projection.questions.map(question => Object.keys(question).sort()), [
    ['options', 'questionRef', 'stem', 'type'], ['options', 'questionRef', 'stem', 'type'], ['options', 'questionRef', 'stem', 'type'],
  ])
  const outcome = await handler.execute({
    type: 'submit_reinforcement_practice', actor: query.actor, context, unitRef: 'lesson:12', taskRef: 'daily-task:9',
    knowledgePointRef: 'knowledge-point:5', responses: ['question:31', 'question:32', 'question:33'].map(questionRef => ({ questionRef, answer: 'A' })),
  })
  assert.equal(outcome.reinforcement.total, 3)
  assert.equal(outcome.reinforcement.correct, 3)
  assert.equal(completed.length, 1)
  assert.equal(completed[0].type, 'complete_task')
  assert.equal(completed[0].taskRef, 'daily-task:9')
})

test('Prisma 强化 scope 仅沿当前 learner 的学习事实恢复 lesson，再要求该 KP 三道可执行题', async () => {
  const queries: any[] = []
  const reader = new PrismaReinforcementScopeReader({
    learningEvidenceRecord: { findMany: async (query: any) => {
      queries.push(query)
      return [{ contentRefs: ['lesson:12'], knowledgePointRefs: ['knowledge-point:5'], occurredAt: new Date('2026-08-26T02:00:00.000Z') }]
    } },
    question: { findMany: async (query: any) => {
      queries.push(query)
      return [{ id: 31, chapterId: 12 }, { id: 32, chapterId: 12 }, { id: 33, chapterId: 12 }]
    } },
  })
  assert.deepEqual(await reader.resolve({ learnerRef: 'student:8', knowledgePointRefs: ['knowledge-point:5'] }), [{
    knowledgePointRef: 'knowledge-point:5', lessonRef: 'lesson:12', questionRefs: ['question:31', 'question:32', 'question:33'],
  }])
  assert.equal(queries[0].where.learnerId, 8)
  assert.deepEqual(queries[1].where, {
    chapterId: 12, status: 1,
    OR: [{ knowledgePointId: 5 }, { knowledgePoints: { some: { knowledgePointId: 5 } } }],
  })
  const insufficient = new PrismaReinforcementScopeReader({
    learningEvidenceRecord: { findMany: async () => [{ contentRefs: ['lesson:12'], knowledgePointRefs: ['knowledge-point:5'], occurredAt: new Date() }] },
    question: { findMany: async () => [{ id: 31, chapterId: 12 }, { id: 32, chapterId: 12 }] },
  })
  assert.deepEqual(await insufficient.resolve({ learnerRef: 'student:8', knowledgePointRefs: ['knowledge-point:5'] }), [])
})

test('Prisma 强化题目 source 只信任该 learner pending 任务的严格计划 target，且不读答案', async () => {
  const queries: any[] = []
  const source = new PrismaReinforcementPracticeSource({
    studyTasksDaily: { findFirst: async (query: any) => { queries.push(query); return { sourceId: 44 } } },
    learningPlanItem: { findUnique: async (query: any) => { queries.push(query); return {
      sourceType: 'unmastered_reinforcement', action: { kind: 'commit_plan_item', target: {
        kind: 'reinforcement_practice', lessonRef: 'lesson:12', knowledgePointRef: 'knowledge-point:5',
        questionRefs: ['question:31', 'question:32', 'question:33'],
      } },
    } } },
    question: { findMany: async (query: any) => { queries.push(query); return [31, 32, 33].map(id => ({
      id, type: 'choice', title: `题${id}`, knowledgePointId: 5, knowledgePoints: [], options: [{ label: 'A', content: '选项' }],
    })) } },
  })
  const scope = await source.loadTaskScope({ learnerRef: 'student:8', taskRef: 'daily-task:9', lessonRef: 'lesson:12', knowledgePointRef: 'knowledge-point:5' }, { allowCompleted: false })
  const questions = await source.loadQuestions(scope)
  assert.equal(queries[0].where.userId, 8)
  assert.equal(queries[0].where.status, 'pending')
  assert.equal(questions.length, 3)
  assert.deepEqual(Object.keys(queries[2].select).sort(), ['id', 'knowledgePointId', 'knowledgePoints', 'options', 'title', 'type'])
  assert.equal(JSON.stringify(queries[2].select).includes('correctAnswer'), false)
  assert.equal(JSON.stringify(queries[2].select).includes('analysis'), false)
})

test('强化练习在学习事实已记录、任务完成暂时失败后重试时不重复判分或记录事实', async () => {
  let records = 0
  let completions = 0
  const grade = { items: ['question:31', 'question:32', 'question:33'].map(questionRef => ({ questionRef, correct: true })), knowledgePointRefs: ['knowledge-point:5'] }
  const handler = new ReinforcementPracticeHandler(
    {
      loadTaskScope: async () => ({ lessonRef: 'lesson:12', knowledgePointRef: 'knowledge-point:5', questionRefs: ['question:31', 'question:32', 'question:33'] }),
      loadQuestions: async () => [],
    },
    { grade: async () => grade },
    { record: async () => { records += 1; return { wrongQuestionRefs: [], evidenceRefs: ['learning-evidence:41'] } } },
    { dispatch: async () => {
      completions += 1
      if (completions === 1) throw new Error('intervention_temporarily_unavailable')
      return { taskRef: 'daily-task:9', learnerRef: 'student:8', correlationId: 'corr', stateVersion: 1, status: 'completed', completedAt: '2026-08-26T03:00:00.000Z', evidenceRefs: ['learning-evidence:42'] }
    } } as any,
    { findReplay: async () => records === 0 ? undefined : {
      stateVersion: 1, correlationId: 'corr', grade, score: 100, allCorrect: true,
      wrongQuestionRefs: [], evidenceRefs: ['learning-evidence:41'],
    } } as any,
  )
  const command = {
    type: 'submit_reinforcement_practice' as const,
    actor: { actorId: 'student:8', role: 'student' as const },
    context: { requestId: 'req', idempotencyKey: 'idem', correlationId: 'corr', occurredAt: '2026-08-26T03:00:00.000Z' },
    unitRef: 'lesson:12', taskRef: 'daily-task:9', knowledgePointRef: 'knowledge-point:5',
    responses: ['question:31', 'question:32', 'question:33'].map(questionRef => ({ questionRef, answer: 'A' })),
  }

  await assert.rejects(handler.execute(command), /intervention_temporarily_unavailable/)
  const recovered = await handler.execute(command)
  assert.equal(records, 1)
  assert.equal(completions, 2)
  assert.equal(recovered.evidenceRefs[0], 'learning-evidence:41')
})

test('强化练习 Prisma adapter 只依赖 LearningPlan 的公共纯契约，不反向导入其 adapter', () => {
  const source = readFileSync(join(process.cwd(), 'src/learning-core/adapters/prisma/prisma-reinforcement-practice-source.ts'), 'utf8')
  assert.doesNotMatch(source, /plan\/adapters\/prisma/)
})
