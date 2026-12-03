import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { solvePhotoMileageLearningMap } from '../src/student/photo-study/photo-mileage-learning-map'
import { photoMileageStem } from './fixtures/photo-mileage-learning-map'

test('#1332 日里程使用带符号的偏差，并让电费沿用第二问的总里程', () => {
  const map = solvePhotoMileageLearningMap(photoMileageStem.replace('-12', '−12'))
  assert.ok(map)
  assert.match(map, /83-34=49/)
  assert.match(map, /-8-12-16\+0\+22\+31\+33=50/)
  assert.match(map, /50\\times7\+\(50\)=400/)
  assert.match(map, /400\\div100\\times15\\times0\.56\\approx33\.60/)
  assert.doesNotMatch(map, /122|10\.25/)
})

test('#1332 使用题面中的天数、基准、费用参数和精确小数', () => {
  const stem = [
    '这两天记录了汽车里程。以50千米为基准，超过50千米的记为+，不足50千米的记为-，正好50千米的记为0。',
    '| 日期 | 第1天 | 第2天 |',
    '| --- | --- | --- |',
    '| 里程偏差/千米 | −0.1 | ＋0.6 |',
    '(1)最多与最少相差多少千米？',
    '(2)这2天共行驶多少千米？',
    '(3)每100千米耗电10度，每度0.1元，求总电费。',
  ].join('\n')
  const map = solvePhotoMileageLearningMap(stem)
  assert.ok(map)
  assert.match(map, /50\.6-49\.9=0\.7/)
  assert.match(map, /50\\times2\+\(0\.5\)=100\.5/)
  assert.match(map, /100\.5\\div100\\times10\\times0\.1\\approx1\.01/)
})

test('#1332 条件缺失、表有歧义和费用有附加条件时沿用模型', () => {
  const variants = [
    photoMileageStem.replace('不足50km的记为“-”', '不足50km的记为“+”'),
    photoMileageStem.replace('第七天', '第六天'),
    photoMileageStem.replace('路程(km)', '路程(m)'),
    photoMileageStem.replace('-12', ''),
    photoMileageStem.replace('-16', '-60'),
    photoMileageStem.replace('连续7天', '连续8天'),
    photoMileageStem.replace('每度电为0.56元', '每度电为0.56元，另加服务费'),
    photoMileageStem.replace('0.56元', '0.56角'),
  ]
  for (const stem of variants) assert.equal(solvePhotoMileageLearningMap(stem), undefined)
})

test('#1332 局部统计、比较费用和附加计费不按全期电费求解', () => {
  for (const [original, replacement] of [
    ['这7天里路程最多', '前两天里路程最多'],
    ['这七天一共行驶了', '前四天一共行驶了'],
    ['这7天的行驶费用', '前两天的行驶费用'],
    ['这7天的行驶费用', '路程最多那一天的行驶费用'],
    ['这7天的行驶费用', '这7天比旧车节省的行驶费用'],
    ['这7天的行驶费用', '这7天的行驶费用和停车费合计'],
  ]) {
    const stem = photoMileageStem.replace(original, replacement)
    assert.notEqual(stem, photoMileageStem)
    assert.equal(solvePhotoMileageLearningMap(stem), undefined, replacement)
  }
})
