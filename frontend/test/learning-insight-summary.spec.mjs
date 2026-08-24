import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  startLearningInsightPageLoad,
  summarizeLearningInsight,
} from '../src/modules/learning-insight.ts'

test('学生首页把同一学习投影归纳为可解释的阶段摘要', () => {
  const summary = summarizeLearningInsight({
    status: 'observed',
    freshness: 'current',
    sourceVersion: 7,
    asOf: '2026-08-25T03:00:00.000Z',
    knowledgePoints: [
      { stage: 'initial_mastery' },
      { stage: 'needs_reinforcement' },
      { stage: 'awaiting_teachback' },
      { stage: 'needs_reinforcement' },
      { stage: 'insufficient_data' },
    ],
  })

  assert.deepEqual(summary, {
    state: 'observed',
    title: '学习画像',
    description: '依据已记录的作答、订正和思路阐述更新',
    freshnessLabel: null,
    groups: [
      { stage: 'needs_reinforcement', label: '需要强化', count: 2 },
      { stage: 'awaiting_teachback', label: '等待思路阐述', count: 1 },
      { stage: 'initial_mastery', label: '初步掌握', count: 1 },
      { stage: 'insufficient_data', label: '证据积累中', count: 1 },
    ],
  })
})

test('证据不足或投影落后时不伪造学习结论', () => {
  assert.deepEqual(summarizeLearningInsight({
    status: 'insufficient_data',
    freshness: 'updating',
    sourceVersion: 0,
    asOf: null,
    knowledgePoints: [],
  }), {
    state: 'insufficient_data',
    title: '学习画像正在积累',
    description: '完成微测、订正或思路阐述后，这里会显示有证据的学习状态',
    freshnessLabel: '画像更新中',
    groups: [],
  })
})

test('可选画像一直未完成时主页数据仍先返回', async () => {
  let insightStarted = false
  const loads = startLearningInsightPageLoad({
    loadPage: async () => ({ profile: { name: '小向' } }),
    loadInsight: () => {
      insightStarted = true
      return new Promise(() => {})
    },
  })

  assert.equal(insightStarted, true)
  assert.deepEqual(await loads.page, { profile: { name: '小向' } })
})

test('可选画像失败被收敛为局部降级结果', async () => {
  const loads = startLearningInsightPageLoad({
    loadPage: async () => ({ profile: { name: '小向' } }),
    loadInsight: async () => { throw new Error('projection unavailable') },
  })

  assert.deepEqual(await loads.insight, { status: 'failed' })
})
