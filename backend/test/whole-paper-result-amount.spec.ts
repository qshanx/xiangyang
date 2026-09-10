import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { WholePaperResultAmountPolicy } from '../src/learning-core/implementation/whole-paper-result-amount'

describe('WholePaperResultAmountPolicy', () => {
  it('encodes bounded hundredth-point amounts and fixed six-place HALF_UP ratios without number arithmetic', () => {
    const policy = new WholePaperResultAmountPolicy()
    const earned = policy.amount(1n)
    const maximum = policy.amount(6n)
    assert.deepStrictEqual(policy.score(earned, maximum), { earned, maximum, decimal: '0.166667' })
    assert.strictEqual(policy.score(policy.amount(5n), policy.amount(8n)).decimal, '0.625000')
    assert.deepStrictEqual(policy.coverage(1, 6), { numeratorCount: 1, denominatorCount: 6, decimal: '0.166667' })
    assert.deepStrictEqual(policy.coverage(0, 0), { numeratorCount: 0, denominatorCount: 0, decimal: null })
    assert.deepStrictEqual(policy.sum([policy.amount(3n), policy.amount(4n)]), policy.amount(7n))
  })

  it('fails closed for noncanonical amounts, nonpositive score maxima, impossible ratios, and count drift', () => {
    const policy = new WholePaperResultAmountPolicy()
    for (const action of [
      () => policy.amount(-1n),
      () => policy.amount(1_000_000_000_000n),
      () => policy.score({ minorUnits: '01', scale: 2 }, policy.amount(1n)),
      () => policy.score(policy.amount(2n), policy.amount(1n)),
      () => policy.score(policy.amount(0n), policy.amount(0n)),
      () => policy.coverage(2, 1),
      () => policy.coverage(1.5, 2),
    ]) {
      assert.throws(action, new RegExp("整卷结果分值输入不一致"))
    }
  })
})
