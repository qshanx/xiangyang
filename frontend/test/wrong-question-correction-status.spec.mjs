import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  toCorrectionResult,
  toWrongQuestionView,
  decodeWrongQuestionList,
  decodeReviewQuestion,
  decodeReviewOutcome,
  formatWrongQuestionAnswer,
  wrongQuestionTypeLabel,
  encodeLegacyMultiChoiceAnswer,
} from '../src/modules/wrong-question-correction.ts'

const wrongBookSource = readFileSync(
  new URL('../src/views/student/WrongBook.vue', import.meta.url),
  'utf8',
)

test('错题本把兼容字段收口为订正状态，不允许页面手工标记掌握', () => {
  assert.match(wrongBookSource, /待订正/)
  assert.match(wrongBookSource, /已订正/)
  assert.match(wrongBookSource, /@\/modules\/wrong-question-correction/)

  assert.doesNotMatch(wrongBookSource, /toggleMastered|标记已掌握|已取消掌握|已掌握此题/)
  assert.doesNotMatch(wrongBookSource, /w\.isMastered|currentReviewWq\.isMastered|reviewResult\?\.isMastered/)
})

test('错题页区分空集与损坏的列表响应，并保留可读题面和来源', () => {
  assert.deepEqual(decodeWrongQuestionList([]), [])
  for (const payload of [null, {}, [{ id: 0, questionId: 1, resolved: false }]]) {
    assert.throws(() => decodeWrongQuestionList(payload), /wrong_question_invalid_response/)
  }
  const [item] = decodeWrongQuestionList([{
    id: 7, questionId: 9, resolved: false, title: '例题', subject: '数学', wrongCount: 2,
    knowledgePoints: ['因式分解'], knowledgePointStatus: 'pending', options: [{ label: 'A', content: '(x+3)²' }],
    userAnswer: 'A', correctAnswer: 'B', sourceCourseName: '八上', sourceLessonTitle: '因式分解',
    coachingCompletedAt: '2026-10-13T00:00:00.000Z',
  }])
  assert.equal(item.title, '例题')
  assert.equal(item.isResolved, false)
  assert.equal(item.coachingCompletedAt, '2026-10-13T00:00:00.000Z')
  assert.equal(item.knowledgePointStatus, 'pending')
  assert.equal(formatWrongQuestionAnswer(item.userAnswer, item.options), 'A. (x+3)²')
  assert.equal(wrongQuestionTypeLabel('single_choice'), '单选题')
  assert.equal(wrongQuestionTypeLabel('unknown_private_type'), '题目')
})

test('错题列表只接受明确的知识点关联状态，并兼容旧接口为待补充', () => {
  const [legacy] = decodeWrongQuestionList([{
    id: 8, questionId: 10, resolved: false, title: '旧题', wrongCount: 1,
    knowledgePoints: [], options: [], userAnswer: '', correctAnswer: '',
  }])
  assert.equal(legacy.knowledgePointStatus, 'missing')
  assert.throws(() => decodeWrongQuestionList([{
    id: 9, questionId: 11, resolved: false, title: '坏状态', wrongCount: 1,
    knowledgePoints: [], knowledgePointStatus: 'guess', options: [], userAnswer: '', correctAnswer: '',
  }]), /wrong_question_invalid_response/)
})

test('错题详情展示已有知识点，不用空占位挤占作答区', () => {
  assert.match(wrongBookSource, /class="knowledge-context"/)
  assert.match(wrongBookSource, /关联知识点/)
  assert.match(wrongBookSource, /knowledgePointStatus === 'matched'/)
  assert.match(wrongBookSource, /v-if="selected.knowledgePoints.length" class="knowledge-context"/)
  assert.doesNotMatch(wrongBookSource, /暂未关联知识点；不影响先完成这道题/)
  assert.match(wrongBookSource, /<summary>题目来源<\/summary>/)
  assert.doesNotMatch(wrongBookSource, /<summary>题目来源与知识点<\/summary>/)
})

test('订正读题不接收错题身份漂移，答对不覆盖后端未订正结果', () => {
  assert.throws(() => decodeReviewQuestion({ id: 10, title: '别的题', options: [] }, 9), /wrong_question_invalid_response/)
  const question = decodeReviewQuestion({ id: 9, type: 'single_choice', title: '题面', options: [{ label: 'A', content: '选项' }] }, 9)
  assert.equal(question.title, '题面')
  const result = decodeReviewOutcome({ isCorrect: true, resolved: false, wrongCount: 1, correctAnswer: 'B', analysis: '解析' })
  assert.equal(result.isCorrect, true)
  assert.equal(result.resolved, false)
  assert.throws(() => decodeReviewOutcome({ isCorrect: 'false', resolved: false, wrongCount: 2 }), /wrong_question_invalid_response/)
})

test('多选保留旧接口答案编码、所有已选项及稳定次序，不在前端判分', () => {
  const options = ['A', 'B', 'C'].map(label => ({ label, content: label }))
  for (const reference of ['AC', 'A、C', 'C,A', 'A，C', 'A, C']) {
    assert.equal(encodeLegacyMultiChoiceAnswer(['C', 'A'], options, reference), reference)
    assert.equal(encodeLegacyMultiChoiceAnswer(['A', 'C'], options, reference), reference)
  }
  assert.equal(encodeLegacyMultiChoiceAnswer(['A', 'B', 'C'], options, 'C,A'), 'C,A,B')
  assert.equal(encodeLegacyMultiChoiceAnswer(['B'], options, 'A、C'), 'B')
  for (const reference of ['A,A', 'A,D', 'A,C B', 'A（说明）', '']) {
    assert.throws(() => encodeLegacyMultiChoiceAnswer([], options, reference), /wrong_question_unsupported_answer_format/)
  }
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
