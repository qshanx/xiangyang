import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { photoCalculationReview } from '../src/student/photo-study/photo-calculation-review'

test('019 核对速度的等值换算、错误单位和量纲', () => {
  const review = photoCalculationReview({ title: '小明100米用时20秒，速度是多少？' })
  for (const answer of ['5米/秒', '18千米/时']) {
    assert.equal(review.issue('100米÷20秒=' + answer), undefined, answer)
  }
  for (const answer of ['5千米/时', '5米']) {
    assert.ok(review.issue('100米÷20秒=' + answer), answer)
  }
})

test('008/023 连续换边只用当轮条件，重新核对原题时不混入改值', () => {
  const question = { title: '三根小棒长3、4、10厘米，能围成三角形吗？' }
  const first = '把第一根改成5厘米呢？'
  const second = '再把第二根改成6厘米呢？'
  const turns = [
    photoCalculationReview(question, first),
    photoCalculationReview(question, second, [first]),
    photoCalculationReview(question),
  ]
  const conclusions = [
    '5+4=9<10，所以不能围成三角形。',
    '5+6=11>10，所以能围成三角形。',
    '3+4=7<10，所以不能围成三角形。',
  ]
  turns.forEach((turn, i) => conclusions.forEach((claim, j) => {
    const issue = turn.issue(claim)
    if (i === j) assert.equal(issue, undefined, claim)
    else assert.ok(issue, claim)
  }))
})
