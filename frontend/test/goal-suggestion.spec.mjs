import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeGoalSuggestion } from '../src/modules/goal-suggestion.ts'

const fence = 'a'.repeat(64)

test('合法候选严格解码，并允许同一课时的不同知识点', () => {
  assert.deepEqual(decodeGoalSuggestion({
    contract: 'goal-suggestion.v1',
    action: 'preview_goal',
    candidates: [
      {
        lessonRef: 'lesson:7', lessonTitle: '一次函数', knowledgePointRef: 'knowledge-point:10',
        title: '斜率', reasonCode: 'exact_name', versionFence: fence,
      },
      {
        lessonRef: 'lesson:7', lessonTitle: '一次函数', knowledgePointRef: 'knowledge-point:11',
        title: '截距', reasonCode: 'section_heading', versionFence: fence,
      },
    ],
  })?.candidates.map(candidate => [candidate.lessonRef, candidate.knowledgePointRef]), [
    ['lesson:7', 'knowledge-point:10'],
    ['lesson:7', 'knowledge-point:11'],
  ])
})

test('任一非法候选使整组隐藏', () => {
  const payload = {
    contract: 'goal-suggestion.v1',
    action: 'preview_goal',
    candidates: [
      {
        lessonRef: 'lesson:7', lessonTitle: '一次函数', knowledgePointRef: 'knowledge-point:10',
        title: '斜率', reasonCode: 'exact_name', versionFence: fence,
      },
      {
        lessonRef: 'lesson:7', lessonTitle: '一次函数', knowledgePointRef: 'knowledge-point:10',
        title: '重复', reasonCode: 'unknown', versionFence: 'A'.repeat(64),
      },
    ],
  }
  assert.equal(decodeGoalSuggestion(payload), null)
})
