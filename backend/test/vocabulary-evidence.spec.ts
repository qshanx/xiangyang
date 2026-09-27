import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { projectVocabulary } from '../src/vocabulary/vocabulary-evidence'

test('单元最近表现保留首次错误；订正、提示和未知帮助不能冒充独立正确', () => {
  const entries = [{ id: 'e1', wordId: 'w1', word: 'apple', meaning: '苹果', unitCode: '1', unitTitle: '第一单元' }, { id: 'e2', wordId: 'w2', word: 'book', meaning: '书', unitCode: '2', unitTitle: '第二单元' }]
  const rows = [
    { wordId: 'w1', direction: 'english_to_chinese', verdict: 'incorrect', isRetry: false, evidence: { hintLevel: 0, answerExposed: false }, createdAt: new Date('2026-09-01'), id: 1 },
    { wordId: 'w1', direction: 'english_to_chinese', verdict: 'correct', isRetry: true, evidence: { hintLevel: 0, answerExposed: true }, createdAt: new Date('2026-09-02'), id: 2 },
    { wordId: 'w1', direction: 'chinese_to_english', verdict: 'correct', isRetry: false, evidence: { hintLevel: 1, answerExposed: false }, createdAt: new Date('2026-09-03'), id: 3 },
    { wordId: 'w1', direction: 'context', verdict: 'correct', isRetry: false, evidence: null, createdAt: new Date('2026-09-04'), id: 4 },
  ]
  const result = projectVocabulary(entries, rows)
  assert.equal(result.units[0].score, 0)
  assert.equal(result.units[0].practicedWords, 1)
  assert.deepEqual(result.words[0].directions, { english_to_chinese: 'incorrect', chinese_to_english: 'assisted', context: 'unknown' })
  assert.equal(result.units[1].score, null)
  assert.equal(result.words[0].errors, 1)
})
