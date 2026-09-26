import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { validateRect } from '../src/student/photo-study/photo-regions'

test('rectangle validation keeps normalized pixel boundaries exact', () => {
  assert.deepEqual(validateRect({ x: 0, y: 0, width: 1200, height: 1600 }, 1200, 1600), { x: 0, y: 0, width: 1200, height: 1600 })
  assert.deepEqual(validateRect({ x: 1199, y: 1599, width: 1, height: 1 }, 1200, 1600), { x: 1199, y: 1599, width: 1, height: 1 })
  for (const rect of [
    { x: 1190, y: 0, width: 20, height: 100 },
    { x: 0, y: 1590, width: 100, height: 20 },
    { x: 0, y: 0, width: 0, height: 1 },
    { x: -1, y: 0, width: 1, height: 1 },
    { x: 0.5, y: 0, width: 1, height: 1 },
    { x: Number.NaN, y: 0, width: 1, height: 1 },
    { x: 0, y: 0, width: Number.POSITIVE_INFINITY, height: 1 },
    { x: 0, y: 0, width: Number.MAX_SAFE_INTEGER, height: 1 },
  ]) assert.throws(() => validateRect(rect, 1200, 1600))
  assert.throws(() => validateRect({ x: 0, y: 0, width: 1, height: 1 }, 0, 1600))
})
