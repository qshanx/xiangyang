import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { cropRegions, mergeOverlappingPreviewRegions, normalizedRectToPixels, validateLocatedQuestions, validateRect } from '../src/student/photo-study/photo-regions'
import type { Region } from '../src/student/photo-study/photo-study.types'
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
    { pageId: 'page', rect: material }, { pageId: 'page', rect: question },
  ]], 'duplicate materials are removed while the main question remains last')
})

test('explicit thousandth coordinates map deterministically into natural pixels', () => {
  assert.deepEqual(normalizedRectToPixels({ x: 49, y: 277, width: 282, height: 45 }, 1000, 650), { x: 49, y: 180, width: 282, height: 30 })
  assert.deepEqual(normalizedRectToPixels({ x: 0, y: 0, width: 1000, height: 1000 }, 1000, 650), { x: 0, y: 0, width: 1000, height: 650 })
  assert.throws(() => normalizedRectToPixels({ x: 990, y: 0, width: 20, height: 100 }, 1000, 650))
  assert.throws(() => normalizedRectToPixels({ x: 0.5, y: 0, width: 100, height: 100 }, 1000, 650))
})

test('preview combines connected same-page crops and keeps separate sources', () => {
  const inner: Region = { pageId: 'one', role: 'material', rect: { x: 5, y: 5, width: 10, height: 10 } }
  const stem: Region = { pageId: 'one', role: 'stem', rect: { x: 0, y: 0, width: 20, height: 20 } }
  const continuation: Region = { pageId: 'one', role: 'material', rect: { x: 19, y: 8, width: 6, height: 10 } }
  const separate: Region = { pageId: 'one', role: 'material', rect: { x: 25, y: 0, width: 3, height: 3 } }
  const nextPage: Region = { ...inner, pageId: 'two' }
  const answer: Region = { ...inner, role: 'answer' }

  assert.deepEqual(mergeOverlappingPreviewRegions([inner, separate, nextPage, continuation, stem, answer]), [
    { ...inner, rect: { x: 0, y: 0, width: 25, height: 20 } }, separate, nextPage, answer,
  ])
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

for (const fixture of [
  {
    name: 'geometry diagram and both dimension labels',
    material: '<rect x="32" y="52" width="140" height="84" fill="none" stroke="#166534" stroke-width="4"/><text x="72" y="42" fill="#1d4ed8">6 cm</text><text x="178" y="100" fill="#be185d">4 cm</text>',
    stem: 'Find the perimeter.',
    markers: [
      { x: 28, y: 48, width: 16, height: 16, color: [22, 101, 52], minimum: 30, label: 'top-left diagram corner' },
      { x: 160, y: 48, width: 16, height: 16, color: [22, 101, 52], minimum: 30, label: 'top-right diagram corner' },
      { x: 28, y: 124, width: 16, height: 16, color: [22, 101, 52], minimum: 30, label: 'bottom-left diagram corner' },
      { x: 160, y: 124, width: 16, height: 16, color: [22, 101, 52], minimum: 30, label: 'bottom-right diagram corner' },
      { x: 70, y: 20, width: 16, height: 28, color: [29, 78, 216], minimum: 40, label: '6 width value' },
      { x: 89, y: 20, width: 39, height: 28, color: [29, 78, 216], minimum: 60, label: 'cm width unit' },
      { x: 176, y: 78, width: 16, height: 28, color: [190, 24, 93], minimum: 10, label: '4 height value' },
      { x: 195, y: 78, width: 35, height: 28, color: [190, 24, 93], minimum: 30, label: 'cm height unit' },
    ],
  },
  {
    name: 'bar chart and all numeric labels',
    material: '<path d="M30 44 V140 H180" fill="none" stroke="#555555" stroke-width="2"/><rect x="42" y="118" width="24" height="20" fill="#166534"/><rect x="94" y="98" width="24" height="40" fill="#166534"/><rect x="146" y="78" width="24" height="60" fill="#166534"/><g fill="#1d4ed8"><text x="47" y="112">2</text><text x="99" y="92">4</text><text x="151" y="72">6</text></g><text x="130" y="40" fill="#be185d">books</text>',
    stem: 'Total books?',
    markers: [
      { x: 42, y: 118, width: 24, height: 20, color: [22, 101, 52], minimum: 300, label: 'two-book bar' },
      { x: 94, y: 98, width: 24, height: 40, color: [22, 101, 52], minimum: 700, label: 'four-book bar' },
      { x: 146, y: 78, width: 24, height: 60, color: [22, 101, 52], minimum: 1000, label: 'six-book bar' },
      { x: 44, y: 90, width: 20, height: 26, color: [29, 78, 216], minimum: 40, label: '2 value label' },
      { x: 96, y: 70, width: 20, height: 26, color: [29, 78, 216], minimum: 40, label: '4 value label' },
      { x: 148, y: 50, width: 20, height: 26, color: [29, 78, 216], minimum: 40, label: '6 value label' },
      { x: 126, y: 18, width: 68, height: 28, color: [190, 24, 93], minimum: 50, label: 'books unit label' },
    ],
  },
]) test(`crop preserves a synthetic ${fixture.name} before its cross-page question`, async () => {
  // These self-authored images verify crop content, not a model's visual recognition.
  const material = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180"><rect width="240" height="180" fill="white"/><g font-family="sans-serif" font-size="20">${fixture.material}</g></svg>`)).png().toBuffer()
  const question = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="112"><rect width="240" height="112" fill="white"/><text x="20" y="56" font-family="sans-serif" font-size="18" fill="#c2410c">${fixture.stem}</text></svg>`)).png().toBuffer()
  const materialRect = { x: 16, y: 16, width: 216, height: 144 }
  const result = await cropRegions([
    { pageId: 'material', rect: materialRect, role: 'material' },
    { pageId: 'question', rect: { x: 8, y: 20, width: 200, height: 64 }, role: 'stem' },
  ], [
    { id: 'material', width: 240, height: 180, data: material },
    { id: 'question', width: 240, height: 112, data: question },
  ])
  const { data: pixels, info } = await sharp(result.data).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  assert.equal(result.mimeType, 'image/jpeg')
  assert.deepEqual([info.width, info.height], [216, 208])
  const countColor = (x: number, y: number, width: number, height: number, color: number[]) => {
    let count = 0
    for (let row = y; row < y + height; row++) for (let column = x; column < x + width; column++) {
      const offset = (row * info.width + column) * info.channels
      // JPEG chroma subsampling spreads thin blue glyphs across adjacent pixels.
      // Keep their blue contrast in the label's own bounds rather than exact RGB.
      const matches = color[2] > color[0] + 60 && color[2] > color[1] + 30
        ? pixels[offset + 2] > pixels[offset] + 60 && pixels[offset + 2] > pixels[offset + 1] + 30
        : color.every((channel, index) => Math.abs(pixels[offset + index] - channel) <= 50)
      if (matches) count++
    }
    return count
  }
  for (const marker of fixture.markers) assert.ok(
    countColor(marker.x - materialRect.x, marker.y - materialRect.y, marker.width, marker.height, marker.color) >= marker.minimum,
    `${marker.label} remains at its material position without clipping or swapping`,
  )
  assert.ok(countColor(0, 144, 200, 64, [194, 65, 12]) >= 80, 'question text remains after the complete material')
  assert.equal(countColor(0, 0, 216, 144, [194, 65, 12]), 0, 'question text is not substituted for the diagram')
})


for (const [width, height] of [[9000, 120], [120, 9000]]) {
  test(`model image copy fits official limits without changing ${width}x${height} source coordinates`, async () => {
    const data = await sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).png().toBuffer()
    const original = Buffer.from(data), rect = { x: 0, y: 0, width, height }
    const result = await cropRegions([{ pageId: 'original', rect }], [{ id: 'original', width, height, data }])
    const metadata = await sharp(result.data).metadata()
    assert.ok(metadata.width! <= 8192 && metadata.height! <= 8192, 'model input must fit the official per-side limit')
    assert.ok(Math.abs(metadata.width! / metadata.height! - width / height) / (width / height) < 0.01, 'the model copy preserves the aspect ratio')
    assert.deepEqual(data, original, 'saved source bytes remain untouched')
    assert.deepEqual(rect, { x: 0, y: 0, width, height }, 'the saved source coordinate system is not scaled')
  })
}

test('a valid narrow question remains its original proportions and is never stretched to a guessed minimum', async () => {
  const width = 689, height = 92
  const data = await sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).png().toBuffer()
  const result = await cropRegions([{ pageId: 'p', rect: { x: 0, y: 0, width, height } }], [{ id: 'p', width, height, data }])
  const meta = await sharp(result.data).metadata()
  assert.deepEqual([meta.width, meta.height], [width, height])
})
