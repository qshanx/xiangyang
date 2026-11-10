import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizePhotoPageContinuation } from '../src/student/photo-study/photo-page-continuation'
import type { PhotoPageProposal } from '../src/student/photo-study/photo-agent-tools'

const sample = (): PhotoPageProposal => ({
  questionKey: 'q1', questionNo: '1', card: { title: '一个长方形的周长为26厘米，求面积。', type: 'short_answer', subject: '数学', options: [], userAnswer: '第3题两小问的作答见下一页。' },
  assessment: { verdict: 'wrong', correctAnswer: '40', analysis: '计算结果为40。' }, answerStatus: 'readable', complete: true, missing: [],
})

test('page-reference alone is not a student answer or a wrong verdict', () => {
  const original = sample(), result = normalizePhotoPageContinuation(original)
  assert.equal(result.card.userAnswer, '')
  assert.equal(result.answerStatus, 'partial')
  assert.equal(result.assessment.verdict, 'pending')
  assert.equal(original.card.userAnswer, '第3题两小问的作答见下一页。')
  original.card.userAnswer = '第 3 题两小问的作答见下一页。'
  assert.equal(normalizePhotoPageContinuation(original).card.userAnswer, '')
})

test('an explicitly missing next-page diagram is exposed and does not invent an answer', () => {
  const original = sample(); original.card.title = '如下一页图所示，长方形边长标注在图中，求面积。'; original.card.userAnswer = ''
  const result = normalizePhotoPageContinuation(original)
  assert.equal(result.complete, false)
  assert.ok(result.missing.includes('需要关联下一页配图'))
  assert.equal(result.assessment.correctAnswer, '')
  assert.equal(result.assessment.verdict, 'pending')
})

test('actual work that mentions another page is retained', () => {
  const original = sample(); original.card.userAnswer = '周长=20厘米，面积见下一页。'
  assert.equal(normalizePhotoPageContinuation(original), original)
})
