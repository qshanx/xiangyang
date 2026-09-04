import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { parseQuestionBankMarkdown } from '../src/learning-core/content/implementation/question-bank-markdown'

const header = '---\nformat: xiangyang-question-bank/v1\n---\n'

test('parses a reviewed Markdown question bank', () => {
  const questions = parseQuestionBankMarkdown(`${header}## Q001\ntype: single_choice\ndifficulty: 1\nstem: 6x 和 9 的公因式是什么？\noptions:\n  A: 1\n  B: 3\n  C: x\nanswer: B\nanalysis: 6 和 9 的最大公因数是 3。\n---\n## Q002\ntype: fill_blank\ndifficulty: 2\nstem: 分解因式 6x+9。\nanswer: 3(2x+3)\nanalysis: 提取公因数 3。`)
  assert.equal(questions.length, 2)
  assert.deepEqual(questions[0].options.map(option => option.isCorrect), [0, 1, 0])
  assert.equal(questions[1].correctAnswer, '3(2x+3)')
})

test('rejects a choice answer that is absent from its options', () => {
  assert.throws(() => parseQuestionBankMarkdown(`${header}## Q001\ntype: single_choice\ndifficulty: 1\nstem: 测试题\noptions:\n  A: 甲\n  B: 乙\nanswer: C\nanalysis: 测试解析。`))
})
