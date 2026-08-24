import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  toCorrectionResult,
  toWrongQuestionView,
} from '../src/modules/wrong-question-correction.ts'

const wrongBookSource = readFileSync(
  new URL('../src/views/student/WrongBook.vue', import.meta.url),
  'utf8',
)

test('错题本把兼容字段收口为订正状态，不允许页面手工标记掌握', () => {
  assert.match(wrongBookSource, /已订正/)
  assert.match(wrongBookSource, /待订正/)
  assert.match(wrongBookSource, /@\/modules\/wrong-question-correction/)

  assert.doesNotMatch(wrongBookSource, /toggleMastered|标记已掌握|已取消掌握|已掌握此题/)
  assert.doesNotMatch(wrongBookSource, /w\.isMastered|currentReviewWq\.isMastered|reviewResult\?\.isMastered/)
})

test('错题列表只信任 canonical resolved，不让旧掌握位覆盖订正事实', () => {
  assert.equal(toWrongQuestionView({ id: 1, resolved: false, isMastered: 1 }).isResolved, false)
  assert.equal(toWrongQuestionView({ id: 2, resolved: true, isMastered: 0 }).isResolved, true)

  assert.throws(
    () => toWrongQuestionView({ id: 3, isMastered: 1 }),
    /wrong_question_invalid_response/,
  )
  assert.throws(
    () => toWrongQuestionView({ id: 4, resolved: 'false', isMastered: 0 }),
    /wrong_question_invalid_response/,
  )
})

test('订正响应优先严格 boolean resolved，并仅对旧 0/1 响应兼容', () => {
  assert.equal(toCorrectionResult({ resolved: false, isMastered: 1 }).resolved, false)
  assert.equal(toCorrectionResult({ resolved: true, isMastered: 0 }).resolved, true)
  assert.equal(toCorrectionResult({ isMastered: 0 }).resolved, false)
  assert.equal(toCorrectionResult({ isMastered: 1 }).resolved, true)

  for (const invalid of [
    { resolved: 'false', isMastered: 0 },
    { isMastered: '0' },
    { isMastered: false },
    null,
  ]) {
    assert.throws(() => toCorrectionResult(invalid), /wrong_question_invalid_response/)
  }
})
