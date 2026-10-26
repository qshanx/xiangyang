import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
const { numberedParts } = require('../scripts/compile-grade8-math-wholebook')
test('top-level subquestions survive an inline reference to a preceding label', () => {
  const parts = numberedParts('说明。\n（1）先观察。\n（2）说明（1）中的规律。', 'q')
  assert.deepEqual(parts.map((part: any) => part.label), ['1', '2'])
  assert.equal(parts[1].text, '说明（1）中的规律。')
  const withImage = numberedParts('3. （1）甲。\n![图中（1）](images/chart.png)\n（2）说明（1）的规律。\n（3）丙。', 'q')
  assert.deepEqual(withImage.map((part: any) => part.label), ['1', '2', '3'])
  assert.deepEqual(numberedParts('（1）甲；（2）乙。', 'q').map((p: any) => p.label), ['1', '2'])
  assert.deepEqual(numberedParts('（1）甲\n（1）乙', 'q'), [])
  assert.deepEqual(numberedParts('图（1）（2）分别说明图（1）（2）。', 'q'), [])
  assert.deepEqual(numberedParts('如图（1）。\n（1）画图。\n（2）说明图（2）。', 'q').map((p: any) => p.label), ['1', '2'])
})
test('central symmetry definition stays separate from its thinking questions', () => {
  const policy = JSON.parse(readFileSync(resolve(__dirname, '../scripts/policies/grade8-math-wholebook/chapter5-source.json'), 'utf8'))
  const items = policy.pages.find((page: any) => page.physicalPage === 136).items
  const activity = items.find((item: any) => item.slug === 'parallelogram-symmetry-thinking')
  const theorem = items.find((item: any) => item.slug === 'parallelogram-central-symmetry')
  assert.match(activity.text, /对称中心并验证.*（2）/s)
  assert.doesNotMatch(theorem.text, /吗|（2）|交流/)
  assert.match(theorem.text, /两条对角线的交点/)
})
