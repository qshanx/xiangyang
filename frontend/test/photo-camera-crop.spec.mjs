import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cameraCropToSource } from '../src/modules/photo-camera-crop.ts'

test('portrait viewfinder maps the visible center of a landscape camera frame', () => {
  const rect = cameraCropToSource({ x: 0, y: 0, width: 1, height: 1 }, 1920, 1080, 360, 640)
  assert.equal(rect.y, 0)
  assert.equal(rect.height, 1)
  assert.ok(Math.abs(rect.width - .31640625) < 1e-9)
  assert.ok(Math.abs(rect.x - .341796875) < 1e-9)
})
test('landscape viewfinder accounts for the hidden top and bottom of a portrait camera', () => {
  const rect = cameraCropToSource({ x: .1, y: .2, width: .7, height: .5 }, 1080, 1920, 640, 360)
  assert.equal(rect.x, .1)
  assert.equal(rect.width, .7)
  assert.ok(Math.abs(rect.y - .405078125) < 1e-9)
  assert.ok(Math.abs(rect.height - .158203125) < 1e-9)
})
test('matching aspect ratios preserve the selected normalized rectangle', () => {
  const rect = { x: .1, y: .2, width: .8, height: .4 }
  assert.deepEqual(cameraCropToSource(rect, 900, 1200, 300, 400), rect)
})
