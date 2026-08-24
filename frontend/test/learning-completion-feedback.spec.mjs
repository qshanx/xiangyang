import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { summarizeLearningCompletion } from '../src/modules/learning-completion-feedback.ts'

test('练习完成反馈只从合法作答计数展示正确率和下一步', () => {
  assert.deepEqual(
    summarizeLearningCompletion({ type: 'practice', correctCount: 2, totalCount: 3 }),
    {
      changes: [
        { label: '本次正确率', text: '67%', up: true },
        { label: '本次练习', text: '已完成', up: true },
      ],
      nextSuggestion: '正确率表现不错，建议去错题本巩固已学知识点。',
      nextButtonText: '去错题本巩固',
      nextRoute: '/student/wrong-book',
    },
  )
  assert.equal(
    summarizeLearningCompletion({ type: 'practice', correctCount: 1, totalCount: 3 }).nextRoute,
    '/student/practice',
  )
})

test('非法或不完整练习计数失败关闭为中性完成反馈', () => {
  const invalidInputs = [
    { type: 'practice', totalCount: 3 },
    { type: 'practice', correctCount: 0 },
    { type: 'practice', correctCount: -1, totalCount: 3 },
    { type: 'practice', correctCount: 4, totalCount: 3 },
    { type: 'practice', correctCount: Number.NaN, totalCount: 3 },
  ]

  for (const input of invalidInputs) {
    assert.deepEqual(summarizeLearningCompletion(input), {
      changes: [{ label: '本次练习', text: '已完成', up: true }],
      nextSuggestion: '本次练习结果暂未同步，可以继续练习或稍后查看练习记录。',
      nextButtonText: '继续练习',
      nextRoute: '/student/practice',
    })
  }
})

test('课时完成反馈只展示课时事实', () => {
  assert.deepEqual(summarizeLearningCompletion({ type: 'lesson' }), {
    changes: [{ label: '课时学习', text: '已完成', up: true }],
    nextSuggestion: '建议进入练习中心完成一次练习，巩固本节课内容。',
    nextButtonText: '去练习中心',
    nextRoute: '/student/practice',
  })
})

test('共享学习完成反馈只依赖纯展示 Module，不拥有网络写入能力', () => {
  const componentSource = readFileSync(
    new URL('../src/components/GrowthFeedback.vue', import.meta.url),
    'utf8',
  )
  const moduleSource = readFileSync(
    new URL('../src/modules/learning-completion-feedback.ts', import.meta.url),
    'utf8',
  )
  const imports = [...componentSource.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(match => match[1])

  assert.deepEqual(imports, ['vue', 'vue-router', '@/modules/learning-completion-feedback'])
  assert.doesNotMatch(componentSource, /\b(?:fetch|XMLHttpRequest|sendBeacon)\b|@\/api\//)
  assert.doesNotMatch(moduleSource, /^\s*import\b/m)
  assert.doesNotMatch(moduleSource, /\b(?:fetch|XMLHttpRequest|sendBeacon)\b|@\/api\//)
})
