import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { normalizeAnswer } from '../src/learning-core/implementation/answer-normalization'

test('normalizeAnswer 等价：LaTeX 包裹、空白、大小写、全角', () => {
  // #538 原始样例：LaTeX 定界符包裹
  assert.equal(normalizeAnswer('$(x-6)^2$'), normalizeAnswer('(x-6)^2'))
  assert.equal(normalizeAnswer('$(x+7)^2$'), normalizeAnswer('(x+7)^2'))
  assert.equal(normalizeAnswer('\\(x=2\\)'), normalizeAnswer('x=2'))
  // 空白与大小写
  assert.equal(normalizeAnswer('X = 2'), normalizeAnswer('x=2'))
  // 全角 ASCII 转半角（R3 建议保留的正例）
  assert.equal(normalizeAnswer('ｘ＝２'), normalizeAnswer('x=2'))
  // 全角小数点转半角后保留（第二轮复评补充）
  assert.equal(normalizeAnswer('２．５'), normalizeAnswer('2.5'))
  // 中文句点
  assert.equal(normalizeAnswer('移项要变号。'), normalizeAnswer('移项要变号'))
})

test('normalizeAnswer 不等价：小数点、上标、内容不同', () => {
  // R2 回归：小数点不能被删
  assert.notEqual(normalizeAnswer('2.5'), normalizeAnswer('25'))
  assert.notEqual(normalizeAnswer('1.23'), normalizeAnswer('12.3'))
  assert.notEqual(normalizeAnswer('2.0'), normalizeAnswer('20'))
  // R3 回归：上标不能被压成普通数字
  assert.notEqual(normalizeAnswer('2³'), normalizeAnswer('23'))
  assert.notEqual(normalizeAnswer('10²'), normalizeAnswer('102'))
  // 全角小数点不能当句点删除（第二轮复评补充）
  assert.notEqual(normalizeAnswer('２．５'), normalizeAnswer('25'))
  assert.notEqual(normalizeAnswer('１．２３'), normalizeAnswer('１２．３'))
  assert.notEqual(normalizeAnswer('２．０'), normalizeAnswer('20'))
  // 内容不同
  assert.notEqual(normalizeAnswer('x=2'), normalizeAnswer('x=3'))
  // 边界声明：不做数值/代数等价
  assert.notEqual(normalizeAnswer('2'), normalizeAnswer('2.0'))
  assert.notEqual(normalizeAnswer('x+1'), normalizeAnswer('1+x'))
})
