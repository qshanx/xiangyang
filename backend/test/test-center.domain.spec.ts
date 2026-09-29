import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { canWrite, draftSchema, normalizeRecognitionQuestion, objectiveGrade, readyQuestions, studentSnapshot, TestQuestion, validateAnswers } from '../src/test-center/test-center.domain'
const q: TestQuestion = { id: randomUUID(), number: '一、1', type: 'single', material: '', stem: '1+1=?', options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }], answer: 'A', analysis: '标准解析', rubric: '答案正确得分', maxCenti: 500, imageIds: [], warnings: [] }
test('material-only recognition retains the entire geometry question in the visible stem', () => {
  const material = '如图，在三角形 ABC 中，∠A=60°，∠B=80°。\n（1）求∠C；\n（2）核对中线。'
  for (const stem of ['', '  ', null, undefined]) {
    const result = normalizeRecognitionQuestion({ ...q, stem, material })
    assert.equal(result.stem, material)
    assert.equal(result.material, '')
    assert.equal(result.answer, q.answer)
  }
  const normal = normalizeRecognitionQuestion({ ...q, material, stem: '求∠C' })
  assert.equal(normal.material, material)
  assert.equal(normal.stem, '求∠C')
})
test('unreviewed payload excludes answers, provenance, rubric and analysis', () => {
  const result = studentSnapshot({ title: '试卷', subject: '数学', questions: [{ ...q, source: { assetId: randomUUID(), page: 1 } }] }, false)
  for (const field of ['answer', 'analysis', 'rubric', 'source', 'answerSource', 'questionId']) assert.equal(field in result.questions[0], false)
})
test('fixed objective grading and teacher-reviewed subjective grading', () => {
  assert.equal(objectiveGrade(q, 'A'), 500); assert.equal(objectiveGrade(q, 'B'), 0)
  assert.equal(objectiveGrade({ ...q, type: 'multiple', answer: 'A,B' }, 'B,A'), 500)
  assert.equal(objectiveGrade({ ...q, type: 'written' }, 'A'), null)
})
test('deadline, submission and withdrawal enforce write boundaries', () => {
  assert.throws(() => canWrite({ state: 'submitted' }, { deadline: null, withdrawnAt: null }), /已交卷/)
  assert.throws(() => canWrite({ state: 'answering' }, { deadline: new Date(0), withdrawnAt: null }), /截止/)
  assert.throws(() => canWrite({ state: 'assigned' }, { deadline: null, withdrawnAt: new Date() }), /撤回/)
  assert.doesNotThrow(() => canWrite({ state: 'answering' }, { deadline: new Date(Date.now() + 60000), withdrawnAt: null }))
})
test('publish requires complete reviewed questions and unique response identities', () => {
  readyQuestions([q])
  assert.throws(() => readyQuestions([{ ...q, warnings: ['不清晰'] }]), /疑点/)
  assert.throws(() => readyQuestions([{ ...q, answer: 'C' }]), /选项/)
  assert.throws(() => readyQuestions([{ ...q, answer: '' }]), /答案/)
  assert.throws(() => validateAnswers([q], [{ questionId: randomUUID(), text: '', imageIds: [] }]), /不属于/)
})
test('recognition accepts numeric question numbers and null optional text fields', () => {
  const source = { assetId: randomUUID(), page: 1, region: null }
  const recognized = normalizeRecognitionQuestion({ ...q, number: 1, material: null, answer: null, analysis: null, rubric: null, source })
  const result = draftSchema.parse({ questions: [recognized] })
  assert.equal(result.questions[0].number, '1')
  assert.equal(result.questions[0].material, '')
  assert.equal(result.questions[0].answer, '')
  assert.equal(result.questions[0].analysis, '')
  assert.equal(result.questions[0].rubric, '')
  assert.equal(result.questions[0].source?.region, '')
})
test('recognition treats a null optional answer source as absent', () => {
  const recognized = normalizeRecognitionQuestion({ ...q, answerSource: null })
  const result = draftSchema.parse({ questions: [recognized] })
  assert.equal(result.questions[0].answerSource, undefined)
})
