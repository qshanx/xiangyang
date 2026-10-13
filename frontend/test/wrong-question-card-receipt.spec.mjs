import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildAiCoachAnswerMessage, findAiCoachSubmission, parseAiCoachOpenTask, splitAiCoachMessage } from '../src/utils/aiCoachQuestion.ts'

test('wrong-question card locks only after its saved server assessment receipt', () => {
  const question = { id: 'fill-1', type: 'fill_blank', stem: '填空' }
  const card = { id: 'saved-card', role: 'assistant', content: '[AI_COACH_QUESTION]' + JSON.stringify(question) + '[/AI_COACH_QUESTION]' }
  const submitted = { id: 'saved-user', role: 'user', content: buildAiCoachAnswerMessage(question, '42', card.id) }
  const history = [card, submitted]
  assert.equal(findAiCoachSubmission(history, card, []), undefined)
  assert.equal(findAiCoachSubmission(history, card)?.answer, '42', 'draft remains recoverable independently from confirmation')
  const receipt = { questionId: 'fill-1', questionMessageId: 'saved-card', questionType: 'fill_blank', answer: '42', verdict: 'correct' }
  assert.equal(findAiCoachSubmission(history, card, [receipt])?.answer, '42')
  assert.equal(findAiCoachSubmission(history, card, [{ ...receipt, questionMessageId: 'older-card' }]), undefined)
  assert.equal(findAiCoachSubmission(history, card, [{ ...receipt, verdict: 'unclear' }]), undefined, 'uncertain feedback must leave the same card available for clarification')
  const revised = { id: 'saved-revised-user', role: 'user', content: buildAiCoachAnswerMessage(question, '43', card.id) }
  assert.equal(findAiCoachSubmission([...history, revised], card)?.answer, '43', 'refresh restores the latest explicit attempt')
  assert.equal(findAiCoachSubmission(history, card, [receipt, { ...receipt, verdict: 'unclear' }]), undefined, 'the latest receipt governs the card state')
})

test('open and matching tasks keep dialogue form and a precise explicit-submit identity', () => {
  for (const type of ['open', 'matching', 'irregular']) {
    const content = '[AI_COACH_QUESTION]' + JSON.stringify({ id: 'task-1', type, stem: '请连线并说明理由。', answer: 'private-reference', rubric: 'private-rubric' }) + '[/AI_COACH_QUESTION]'
    assert.deepEqual(parseAiCoachOpenTask(content), { id: 'task-1', stem: '请连线并说明理由。' })
    const displayed = splitAiCoachMessage(content)
    assert.equal(displayed.question, undefined)
    assert.equal(displayed.openQuestion, true)
    assert.doesNotMatch(displayed.markdown, /private-reference|private-rubric/)
  }
  assert.equal(parseAiCoachOpenTask('[AI_COACH_QUESTION]{"type":"open","stem":"missing identity"}[/AI_COACH_QUESTION]'), undefined)
})
