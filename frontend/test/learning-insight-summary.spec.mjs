import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createLearningInsightPageResource,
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

test('画像一直未完成时深 Module 仍先返回主页数据', async () => {
  const resource = createLearningInsightPageResource(
    () => new Promise(() => {}),
  )

  const page = await resource.load(async () => ({ page: 'analysis' }))

  assert.deepEqual(page, { page: 'analysis' })
  assert.deepEqual(resource.state.value, { status: 'loading' })
})

test('画像异步失败被收敛为局部降级状态', async () => {
  const resource = createLearningInsightPageResource(
    async () => { throw new Error('projection unavailable') },
  )

  const page = await resource.load(async () => ({ page: 'analysis' }))
  await Promise.resolve()

  assert.deepEqual(page, { page: 'analysis' })
  assert.deepEqual(resource.state.value, { status: 'failed' })
})

test('重试后较旧的画像响应不得覆盖新结果', async () => {
  const resolvers = []
  const resource = createLearningInsightPageResource(
    () => new Promise(resolve => resolvers.push(resolve)),
  )

  await resource.load(async () => ({ run: 1 }))
  await resource.load(async () => ({ run: 2 }))
  resolvers[1]({
    status: 'observed',
    freshness: 'current',
    knowledgePoints: [{ stage: 'initial_mastery' }],
  })
  await Promise.resolve()
  resolvers[0]({
    status: 'insufficient_data',
    freshness: 'updating',
    knowledgePoints: [],
  })
  await Promise.resolve()

  assert.equal(resource.state.value.status, 'loaded')
  assert.equal(resource.state.value.summary.title, '学习画像')
  assert.deepEqual(resource.state.value.summary.groups, [
    { stage: 'initial_mastery', label: '初步掌握', count: 1 },
  ])
})

test('画像 Adapter 同步抛错也只降级局部状态', async () => {
  const resource = createLearningInsightPageResource(() => {
    throw new Error('adapter failed before returning a promise')
  })

  const page = await resource.load(async () => ({ page: 'analysis' }))

  assert.deepEqual(page, { page: 'analysis' })
  assert.deepEqual(resource.state.value, { status: 'failed' })
})
