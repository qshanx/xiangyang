import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { GoalTopicMatcher } from '../src/learning-core/round/implementation/goal-topic-matcher'
import { RoutedLearningUnit } from '../src/learning-core/implementation/routed-learning-unit'

test('goal topic matcher only emits authorized formal knowledge points in stable order', async () => {
  const matcher = new GoalTopicMatcher({ listGoalSources: async () => [
    { lessonRef: 'lesson:2', courseRef: 'course:1', lessonTitle: '分数', contentRefs: ['knowledge-base:3'], lessonEligibilityRevision: 'a', courseIndex: 0, lessonIndex: 0 },
  ] } as any, { listLessonKnowledgePoints: async () => ({ membershipRevision: 'm', candidates: [
    { knowledgePointRef: 'knowledge-point:8', title: '分数意义', revision: 'p8' }, { knowledgePointRef: 'knowledge-point:7', title: '分数', revision: 'p7' },
  ] }) } as any)
  const result = await matcher.suggest('student:9', '我想学：分数！'.replace('我想学：', ''))
  assert.deepEqual(result.map(item => [item.lessonRef, item.lessonTitle, item.knowledgePointRef, item.reasonCode]), [['lesson:2', '分数', 'knowledge-point:7', 'exact_name'], ['lesson:2', '分数', 'knowledge-point:8', 'section_heading']])
  assert.notEqual(result[0].versionFence, result[1].versionFence)
  assert.notEqual(result[0].versionFence, (await matcher.suggest('student:10', '分数'))[0].versionFence)
})

test('ordinary chat skips goal matching before any authorized-range read', async () => {
  let calls = 0
  const unit = new RoutedLearningUnit({ execute: async () => ({ unitId: 'u', correlationId: 'c', stateVersion: 1, state: 'learning', answer: { content: '你好', sources: [] }, evidenceRefs: [], nextAction: 'continue' }), stream: async function * () {} } as any, {} as any, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, { suggest: async () => { calls += 1; return [] } } as any)
  await unit.execute({ type: 'ask', actor: { actorId: 'student:9', role: 'student' }, context: { requestId: 'r', idempotencyKey: 'k', correlationId: 'c', occurredAt: '2026-08-30T00:00:00.000Z' }, conversationRef: 'student-v1:1', content: '你好' })
  assert.equal(calls, 0)
})
