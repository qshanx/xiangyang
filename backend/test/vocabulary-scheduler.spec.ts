import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { chineseAnswerCandidates, normalizeChineseAnswer, normalizeEnglishAnswer, scheduleVocabularyReview } from '../src/vocabulary/vocabulary-scheduler'

test('词汇复习：连续答对才拉长间隔，不使用固定日期表', () => {
  const now = new Date('2026-09-13T08:00:00.000Z')
  const first = scheduleVocabularyReview({ state: 'new', correctStreak: 0, intervalDays: 0 }, 'correct', now)
  const second = scheduleVocabularyReview(first, 'correct', first.dueAt)

  assert.equal(first.intervalDays, 1)
  assert.equal(second.intervalDays, 3)
  assert.equal(second.state, 'learning')
})

test('词汇复习：错误比接近答案更快回来，待确认不惩罚学生', () => {
  const now = new Date('2026-09-13T08:00:00.000Z')
  const current = { state: 'stable' as const, correctStreak: 5, intervalDays: 14 }
  const wrong = scheduleVocabularyReview(current, 'incorrect', now)
  const partial = scheduleVocabularyReview(current, 'partial', now)
  const uncertain = scheduleVocabularyReview(current, 'uncertain', now)

  assert.equal(wrong.intervalDays, 0)
  assert.equal(partial.intervalDays, 1)
  assert.equal(uncertain.correctStreak, 5)
  assert.equal(uncertain.dueAt.getTime(), now.getTime())
})

test('词汇答案规范化保留英文拼写与中文语义的不同规则', () => {
  assert.equal(normalizeEnglishAnswer('  Take   Care '), 'take care')
  assert.equal(normalizeChineseAnswer(' 小心、注意。 '), '小心注意')
})

test('词汇中文释义接受完整同义义项，不用子串猜测含义', () => {
  assert.deepEqual(chineseAnswerCandidates('现在；立刻', []), ['现在立刻', '现在', '立刻'])
  assert.ok(chineseAnswerCandidates('现在；立刻', []).includes(normalizeChineseAnswer('立刻')))
  assert.ok(!chineseAnswerCandidates('现在；立刻', []).includes(normalizeChineseAnswer('在')))
  assert.ok(chineseAnswerCandidates('小心、注意', ['当心']).includes(normalizeChineseAnswer('当心')))
})
