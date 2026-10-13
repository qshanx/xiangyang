import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildAiCoachAnswerMessage, findAiCoachSubmission } from '../src/utils/aiCoachQuestion.ts'
const q = { id: 'q1', type: 'fill_blank', stem: '填写结果' }
const card = id => ({ id, role: 'assistant', content: `[AI_COACH_QUESTION]${JSON.stringify(q)}[/AI_COACH_QUESTION]` })
const answer = (value, messageId) => ({ role: 'user', content: buildAiCoachAnswerMessage(q, value, messageId) })

test('重复编号按消息恢复，刷新对象和插入历史不改变归属', () => {
  const first = card(10), second = card(20)
  const messages = [first, second, answer('2', '20')]
  assert.equal(findAiCoachSubmission(messages, first), undefined)
  assert.equal(findAiCoachSubmission(messages, second)?.answer, '2')
  messages.push(answer('1', '10'))
  const reloaded = JSON.parse(JSON.stringify([card(1), ...messages]))
  assert.equal(findAiCoachSubmission(reloaded, { ...first })?.answer, '1')
  assert.equal(findAiCoachSubmission(reloaded, { ...second })?.answer, '2')
})
test('旧格式答案不越过下一道同编号题，仍恢复紧随原题的答案', () => {
  const first = card('first'), second = card('second')
  assert.equal(findAiCoachSubmission([first, second, answer('2')], first), undefined)
  assert.equal(findAiCoachSubmission([first, answer('1'), second, answer('2')], first)?.answer, '1')
  assert.equal(findAiCoachSubmission([first, second, answer('2')], second)?.answer, '2')
})
test('未保存消息按对象定位，不匹配其他题目的显式答案', () => {
  const first = card(undefined), second = card(undefined)
  assert.equal(findAiCoachSubmission([first, second, answer('2')], first), undefined)
  assert.equal(findAiCoachSubmission([first, second, answer('2')], second)?.answer, '2')
  assert.equal(findAiCoachSubmission([card(10), answer('2', '20')], card(10)), undefined)
  assert.equal(findAiCoachSubmission([card(10)], card(99)), undefined)
})
test('乐观插入但尚未确认的本地用户消息不标记题卡已作答', () => {
  const question = card('saved-card')
  const optimistic = { ...answer('2', 'saved-card'), id: 'local-card-saved-card' }
  assert.equal(findAiCoachSubmission([question, optimistic], question), undefined)
  assert.equal(findAiCoachSubmission([question, { ...optimistic, id: 'confirmed-answer' }], question)?.answer, '2')
})
