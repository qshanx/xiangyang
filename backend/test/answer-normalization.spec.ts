import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { normalizeAnswer } from '../src/learning-core/implementation/answer-normalization'

test('normalizeAnswer 等价：LaTeX 包裹、空白、大小写、全角、中文句点', () => {
  // LaTeX 定界符
  assert.equal(normalizeAnswer('$x=2$'), normalizeAnswer('x=2'))
  assert.equal(normalizeAnswer('\\(x=2\\)'), normalizeAnswer('x=2'))
  // 空白与大小写
  assert.equal(normalizeAnswer('X = 2'), normalizeAnswer('x=2'))
  // 全角（NFKC）
  assert.equal(normalizeAnswer('ｘ＝２'), normalizeAnswer('x=2'))
  // 中文解释的空白差异
  assert.equal(normalizeAnswer('系数是 2'), normalizeAnswer('系数是2'))
  // 中文句点
  assert.equal(normalizeAnswer('移项要变号。'), normalizeAnswer('移项要变号'))
})

test('normalizeAnswer 不等价：内容不同仍判错，数值等价不在范围', () => {
  assert.notEqual(normalizeAnswer('x=2'), normalizeAnswer('x=3'))
  // 边界声明：不做数值/代数等价
  assert.notEqual(normalizeAnswer('2'), normalizeAnswer('2.0'))
  assert.notEqual(normalizeAnswer('x+1'), normalizeAnswer('1+x'))
})
