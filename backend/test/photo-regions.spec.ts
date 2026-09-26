import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { cropRegions, normalizedRectToPixels, validateLocatedQuestions, validateRect } from '../src/student/photo-study/photo-regions'
import sharp = require('sharp')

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

test('location validates the entire result before yielding ordered material', () => {
  const page = { id: 'page', width: 1200, height: 1600 }
  const material = { x: 0, y: 0, width: 1200, height: 300 }
  const question = { x: 0, y: 300, width: 1200, height: 500 }
  assert.deepEqual(validateLocatedQuestions([{ rect: question, materialRects: [material] }], page), [[
    { pageId: 'page', rect: material }, { pageId: 'page', rect: question },
  ]])
  assert.deepEqual(validateLocatedQuestions([], page), [])
  assert.throws(() => validateLocatedQuestions([{ rect: question, materialRects: [] }, { rect: { ...question, x: 1199 }, materialRects: [] }], page))
  assert.throws(() => validateLocatedQuestions([{ rect: question }], page))
  assert.deepEqual(validateLocatedQuestions([{ rect: question, materialRects: [question, material, material] }], page), [[
    { pageId: 'page', rect: question }, { pageId: 'page', rect: material },
  ]], 'identical source rectangles appear once per candidate, in first-seen order')
})

test('explicit thousandth coordinates map deterministically into natural pixels', () => {
  assert.deepEqual(normalizedRectToPixels({ x: 49, y: 277, width: 282, height: 45 }, 1000, 650), { x: 49, y: 180, width: 282, height: 30 })
  assert.deepEqual(normalizedRectToPixels({ x: 0, y: 0, width: 1000, height: 1000 }, 1000, 650), { x: 0, y: 0, width: 1000, height: 650 })
  assert.throws(() => normalizedRectToPixels({ x: 990, y: 0, width: 20, height: 100 }, 1000, 650))
  assert.throws(() => normalizedRectToPixels({ x: 0.5, y: 0, width: 100, height: 100 }, 1000, 650))
})

test('crop keeps ordered material and question pixels from two normalized pages', async () => {
  const red = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ff0000' } }).png().toBuffer()
  const blue = await sharp({ create: { width: 3, height: 1, channels: 3, background: '#0000ff' } }).png().toBuffer()
  const result = await cropRegions([
    { pageId: 'material', rect: { x: 0, y: 0, width: 2, height: 2 } },
    { pageId: 'question', rect: { x: 0, y: 0, width: 3, height: 1 } },
  ], [
    { id: 'material', width: 2, height: 2, data: red },
    { id: 'question', width: 3, height: 1, data: blue },
  ])
  const metadata = await sharp(result.data).metadata()
  assert.deepEqual([metadata.width, metadata.height], [3, 3])
  const pixels = await sharp(result.data).raw().toBuffer()
  assert.ok(pixels[0] > pixels[2], 'material remains first')
  assert.ok(pixels[2 * 3 * 3 + 2] > pixels[2 * 3 * 3], 'question remains last')
  await assert.rejects(cropRegions([{ pageId: 'foreign', rect: { x: 0, y: 0, width: 1, height: 1 } }], [{ id: 'material', width: 2, height: 2, data: red }]))
})
