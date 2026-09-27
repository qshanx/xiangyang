import assert from 'node:assert/strict'
import { test } from 'node:test'
import { splitAiCoachMessage } from '../src/utils/aiCoachQuestion.ts'

const block = value => `[AI_COACH_QUESTION]${JSON.stringify(value)}[/AI_COACH_QUESTION]`
const stem = '已知 $AC=CB$，$CD=CE$，且两组线段分别垂直，求证 $AD=BE$。'

for (const type of ['short_answer', 'essay', 'open', 'open_ended', 'written_response']) {
  test(`完整 ${type} 解答题按普通正文呈现而不是题卡失败`, () => {
    const parsed = splitAiCoachMessage('请完成证明。\n' + block({ id: 'proof-1', type, stem, answer: '私有参考答案', rubric: '私有评分依据' }))
    assert.equal(parsed.markdown, `请完成证明。\n\n${stem}`)
    assert.equal(parsed.openQuestion, true)
    assert.equal(parsed.question, undefined)
    assert.doesNotMatch(parsed.markdown, /AI_COACH|私有/)
  })
}

test('开放题保留前面的配图且不读取协议后的额外题目或答案', () => {
  const prefix = '```geometry\n{"points":[]}\n```'
  const parsed = splitAiCoachMessage(prefix + '\n' + block({ type: 'short_answer', stem }) + '\n答案不应展示')
  assert.equal(parsed.markdown, prefix + '\n\n' + stem)
})

test('缺失题干、残缺选择题、未知类型或未完成协议不能降级成完整解答题', () => {
  for (const value of [
    { type: 'short_answer' }, { type: 'short_answer', stem: ' ' },
    { type: 'short_answer', stem: '长'.repeat(6001) },
    { type: 'single_choice', stem, options: [] }, { type: 'unknown', stem },
  ]) {
    const parsed = splitAiCoachMessage('前言\n' + block(value))
    assert.equal(parsed.markdown, '前言')
    assert.equal(parsed.openQuestion, undefined)
    assert.equal(parsed.question, undefined)
  }
  for (const value of ['{not-json}[/AI_COACH_QUESTION]', '{"type":"short_answer","stem":"未完成"}']) {
    assert.deepEqual(splitAiCoachMessage('前言\n[AI_COACH_QUESTION]' + value), { markdown: '前言' })
  }
})

test('普通解答题正文无需协议也能保持原样', () => {
  assert.deepEqual(splitAiCoachMessage(stem), { markdown: stem })
})
