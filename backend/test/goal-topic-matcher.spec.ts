import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { GoalTopicMatcher } from '../src/learning-core/round/implementation/goal-topic-matcher'
import { RoutedLearningUnit } from '../src/learning-core/implementation/routed-learning-unit'
import { attachLegacyV1Response, readLegacyV1Response } from '../src/learning-core/adapters/http/v1-legacy-response'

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

test('V1 goal suggestion preserves the non-enumerable legacy compatibility response', async () => {
  const outcome: any = {
    unitId: 'student-v1:4', correlationId: 'c', stateVersion: 1, state: 'learning',
    answer: { content: '分数表示整体的一部分。', sources: [] }, evidenceRefs: [], nextAction: 'continue',
  }
  const legacyResponse = { content: '分数表示整体的一部分。', sources: [], modelName: 'Seven老师', debug: { legacy: true } }
  attachLegacyV1Response(outcome, legacyResponse)
  const unit = new RoutedLearningUnit(
    { execute: async () => outcome, stream: async function * () {} } as any,
    {} as any,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined,
    { suggest: async () => [{ lessonRef: 'lesson:2', lessonTitle: '分数', knowledgePointRef: 'knowledge-point:7', title: '分数', reasonCode: 'exact_name', versionFence: 'fence' }] } as any,
  )

  const result = await unit.execute({
    type: 'ask', actor: { actorId: 'student:9', role: 'student' },
    context: { requestId: 'r', idempotencyKey: 'k', correlationId: 'c', occurredAt: '2026-08-30T00:00:00.000Z' },
    conversationRef: 'student-v1:4', content: '请讲解分数',
  })

  assert.equal(readLegacyV1Response(result as any), legacyResponse)
  assert.deepEqual((result as any).goalSuggestion, {
    contract: 'goal-suggestion.v1', action: 'preview_goal',
    candidates: [{ lessonRef: 'lesson:2', lessonTitle: '分数', knowledgePointRef: 'knowledge-point:7', title: '分数', reasonCode: 'exact_name', versionFence: 'fence' }],
  })
})
