import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  InsightPlanCandidateSource,
  PrismaReinforcementScopeReader,
} from '../src/learning-core/plan/adapters/prisma/prisma-insight-plan-candidate'
import { PrismaReinforcementPracticeSource } from '../src/learning-core/adapters/prisma/prisma-reinforcement-practice-source'
import { decodePlanItemAction } from '../src/learning-core/plan/public/v1/plan-item-action'

test('存量三题计划 JSON 只解码为 retired，不保留 question refs 作为可执行指针', () => {
  assert.deepEqual(decodePlanItemAction({
    kind: 'commit_plan_item', target: {
      kind: 'reinforcement_practice', lessonRef: 'lesson:12', knowledgePointRef: 'knowledge-point:5',
      questionRefs: ['question:31', 'question:32', 'question:33'],
    },
  }), {
    kind: 'commit_plan_item',
    target: { kind: 'reinforcement_practice_retired', lessonRef: 'lesson:12', knowledgePointRef: 'knowledge-point:5' },
  })
})

test('未掌握候选只在权威 evidence 可解析到课时、章节和知识点时生成五题周期 pointer', async () => {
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
          knowledgePointRef: 'knowledge-point:5', lessonRef: 'lesson:12', chapterRef: 'chapter:4',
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
      chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5',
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

test('Prisma 强化 scope 仅沿当前 learner 的学习事实恢复 lesson，再读取知识点权威章节', async () => {
  const queries: any[] = []
  const reader = new PrismaReinforcementScopeReader({
    learningEvidenceRecord: { findMany: async (query: any) => {
      queries.push(query)
      return [{ contentRefs: ['lesson:12'], knowledgePointRefs: ['knowledge-point:5'], occurredAt: new Date('2026-08-26T02:00:00.000Z') }]
    } },
    knowledgePoint: { findMany: async (query: any) => {
      queries.push(query)
      return [{ id: 5, chapterId: 4 }]
    } },
  })
  assert.deepEqual(await reader.resolve({ learnerRef: 'student:8', knowledgePointRefs: ['knowledge-point:5'] }), [{
    knowledgePointRef: 'knowledge-point:5', lessonRef: 'lesson:12', chapterRef: 'chapter:4',
  }])
  assert.equal(queries[0].where.learnerId, 8)
  assert.deepEqual(queries[1].where, { id: { in: [5] } })
  const insufficient = new PrismaReinforcementScopeReader({
    learningEvidenceRecord: { findMany: async () => [{ contentRefs: ['lesson:12'], knowledgePointRefs: ['knowledge-point:5'], occurredAt: new Date() }] },
    knowledgePoint: { findMany: async () => [] },
  })
  assert.deepEqual(await insufficient.resolve({ learnerRef: 'student:8', knowledgePointRefs: ['knowledge-point:5'] }), [])
})

test('旧三题 Prisma source 对遗留任务显式 retired，且不再读取题目或计划 target', async () => {
  const queries: any[] = []
  const source = new PrismaReinforcementPracticeSource({
    studyTasksDaily: { findFirst: async (query: any) => { queries.push(query); return { sourceId: 44 } } },
  })
  await assert.rejects(
    source.loadTaskScope({ learnerRef: 'student:8', taskRef: 'daily-task:9', lessonRef: 'lesson:12', knowledgePointRef: 'knowledge-point:5' }, { allowCompleted: false }),
    (error: unknown) => (error as { code?: string }).code === 'dependency_unavailable',
  )
  assert.equal(queries.length, 1)
})

test('强化练习 Prisma adapter 只依赖 LearningPlan 的公共纯契约，不反向导入其 adapter', () => {
  const source = readFileSync(join(process.cwd(), 'src/learning-core/adapters/prisma/prisma-reinforcement-practice-source.ts'), 'utf8')
  assert.doesNotMatch(source, /plan\/adapters\/prisma/)
})
