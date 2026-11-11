import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { matchPhotoLocations } from '../src/student/photo-study/photo-location-match'
import type { PhotoImageLayout } from '../src/ocr/photo-image-layout'

const pageId = 'page', scope = { x: 10, y: 20, width: 1000, height: 1000 }
const layout: PhotoImageLayout = { version: 1, coordinateSpace: 'normalized_1000', lines: [
  { id: 1, text: '1. 已知集合A求结果', confidence: .9, rect: { x: 100, y: 100, width: 500, height: 20 } },
  { id: 2, text: '2. 不等式求解集', confidence: .9, rect: { x: 100, y: 400, width: 500, height: 20 } },
] }
const candidates = [
  { id: 'a', source: { pageId, questionNo: '1' }, card: { title: '已知集合A求结果' } },
  { id: 'b', source: { pageId, questionNo: '2' }, card: { title: '不等式求解集' } },
]
const locations = [
  { rect: { x: 50, y: 380, width: 800, height: 150 }, materialRects: [] },
  { rect: { x: 50, y: 80, width: 800, height: 150 }, materialRects: [{ x: 50, y: 250, width: 80, height: 80 }] },
]
test('matches observed text, not location order, and translates crop coordinates', () => {
  const result = matchPhotoLocations(candidates, locations, layout, 1000, 1000, pageId, scope)
  assert.deepEqual(result.get('a'), [{ pageId, rect: { x: 60, y: 100, width: 800, height: 150 } }, { pageId, rect: { x: 60, y: 270, width: 80, height: 80 } }])
  assert.equal(result.get('b')?.[0].rect.y, 400)
})
test('ambiguous numbers and mismatched text never produce a guessed association', () => {
  const repeated = [...candidates, { ...candidates[0], id: 'c' }]
  assert.equal(matchPhotoLocations(repeated, locations, layout, 1000, 1000, pageId, scope).has('a'), false)
  assert.equal(matchPhotoLocations([{ ...candidates[0], card: { title: '完全不同的内容' } }], locations, layout, 1000, 1000, pageId, scope).size, 0)
})

test('recovers a numbered single-column page when the locator returns no frames', () => {
  const result = matchPhotoLocations(candidates, [], layout, 1000, 1000, pageId, scope)
  assert.deepEqual(result.get('a'), [{ pageId, rect: { x: 10, y: 120, width: 1000, height: 299 } }])
  assert.equal(result.get('b')?.[0].rect.y, 420)
  const columns = { ...layout, lines: [layout.lines[0], { ...layout.lines[1], rect: { ...layout.lines[1].rect, x: 450 } }] }
  assert.equal(matchPhotoLocations(candidates, [], columns, 1000, 1000, pageId, scope).size, 0)
})
