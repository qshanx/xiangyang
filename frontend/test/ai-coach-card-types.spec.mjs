import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readAiCoachQuestion, splitAiCoachMessage, encodeAiCoachAnswer, aiCoachAnswerParts, isAiCoachAnswerComplete, isAiCoachAnswerTooLong, buildAiCoachAnswerMessage, parseAiCoachAnswer } from '../src/utils/aiCoachQuestion.ts'

const block = value => `[AI_COACH_QUESTION]${JSON.stringify(value)}[/AI_COACH_QUESTION]`
const base = { id: 'card-1', stem: '请完成当前题目' }
test('单选与多选只使用完整连续的明确选项，不从正文猜选项', () => {
  for (const type of ['single_choice', 'multiple_choice']) {
    const question = readAiCoachQuestion({ ...base, type, options: [{ label: 'A', text: '第一项' }, { label: 'B', text: '第二项' }] })
    assert.ok(question)
    assert.equal(isAiCoachAnswerComplete(question, 'A,B'), type === 'multiple_choice')
    for (const answer of ['', 'C', 'A,A', 'A,C']) assert.equal(isAiCoachAnswerComplete(question, answer), false)
    assert.equal(readAiCoachQuestion({ ...base, type, options: [{ label: 'A', text: '第一项' }, { label: 'C', text: '第三项' }] }), undefined)
  }
  assert.equal(splitAiCoachMessage('A. 一个选项 B. 另一个选项').question, undefined)
})
test('判断题附理由必须真实选择且填写理由，恢复保留选择和理由', () => {
  const question = readAiCoachQuestion({ ...base, type: 'true_false', requireReason: true })
  const answer = encodeAiCoachAnswer(question, ['错误'], '三个条件并未同时满足')
  assert.equal(isAiCoachAnswerComplete(question, answer), true)
  assert.equal(isAiCoachAnswerComplete(question, encodeAiCoachAnswer(question, ['错误'])), false)
  assert.equal(isAiCoachAnswerComplete(question, encodeAiCoachAnswer(question, ['A'], '理由')), false)
  assert.deepEqual(aiCoachAnswerParts(question, answer), { values: ['错误'], reason: '三个条件并未同时满足' })
  const message = buildAiCoachAnswerMessage(question, answer, 'saved-question-1')
  assert.match(message, /^我的选择：错误\n理由：三个条件并未同时满足/)
  assert.equal(parseAiCoachAnswer(message).answer, answer)
})
test('多空按空位ID保存，一次完整提交且全部空位必填', () => {
  const question = readAiCoachQuestion({ ...base, type: 'fill_blank', blanks: [{ id: 'verb', label: 'be动词' }, { id: 'subject' }] })
  const answer = encodeAiCoachAnswer(question, ['are', 'My brother and I'])
  assert.equal(isAiCoachAnswerComplete(question, answer), true)
  assert.equal(isAiCoachAnswerComplete(question, encodeAiCoachAnswer(question, ['are'])), false)
  assert.deepEqual(aiCoachAnswerParts(question, answer).values, ['are', 'My brother and I'])
  const message = buildAiCoachAnswerMessage(question, answer)
  assert.match(message, /^我的答案：be动词：are；第2空：My brother and I/)
  assert.equal(parseAiCoachAnswer(message).answer, answer)
  assert.equal(readAiCoachQuestion({ ...base, type: 'fill_blank', blanks: [{ id: 'same' }, { id: 'same' }] }), undefined)
})
test('三上不规则题明确标成开放或连线时保留题干走对话，参考答案不泄露', () => {
  for (const type of ['matching', 'irregular', 'open_ended']) {
    const result = splitAiCoachMessage(block({ ...base, type, answer: '内部参考', rubric: '评分依据' }))
    assert.equal(result.openQuestion, true)
    assert.equal(result.markdown, base.stem)
    assert.equal(result.question, undefined)
    assert.doesNotMatch(result.markdown, /内部参考|评分依据|AI_COACH/)
  }
})
test('多空总负载超出保存协议时保留草稿但禁止提交', () => {
  const question = readAiCoachQuestion({ ...base, type: 'fill_blank', blanks: Array.from({ length: 5 }, (_, index) => ({ id: 'blank-' + index })) })
  const answer = encodeAiCoachAnswer(question, Array(5).fill('字'.repeat(500)))
  assert.equal(isAiCoachAnswerTooLong(question, answer), true)
  assert.equal(isAiCoachAnswerComplete(question, answer), false)
  assert.equal(aiCoachAnswerParts(question, answer).values[4].length, 500)
})
