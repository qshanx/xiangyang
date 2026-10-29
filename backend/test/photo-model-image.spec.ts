import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import sharp = require('sharp')
import { preparePhotoModelImage } from '../src/student/photo-study/photo-regions'

test('model-only image preparation resolves transparency and EXIF orientation without changing the source', async () => {
  const alpha = await sharp({ create: { width: 4, height: 6, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()
  const transparent = await preparePhotoModelImage({ mimeType: 'image/png', data: alpha })
  const pixels = await sharp(transparent.data).raw().toBuffer()
  assert.ok(pixels.every(value => value > 240), 'transparent question background is white instead of black')
  const original = await sharp({ create: { width: 12, height: 24, channels: 3, background: '#ffffff' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer()
  const saved = Buffer.from(original)
  const rotated = await preparePhotoModelImage({ mimeType: 'image/jpeg', data: original })
  const meta = await sharp(rotated.data).metadata()
  assert.deepEqual([meta.width, meta.height], [24, 12]); assert.equal(meta.orientation, undefined)
  assert.deepEqual(original, saved)
})

test('corrupt or cancelled image preparation cannot reach a model-ready representation', async () => {
  await assert.rejects(preparePhotoModelImage({ mimeType: 'image/jpeg', data: Buffer.from('invalid-image') }), /题图无法读取/)
  const controller = new AbortController(), reason = new Error('synthetic cancelled before decode')
  controller.abort(reason)
  await assert.rejects(preparePhotoModelImage({ mimeType: 'image/jpeg', data: Buffer.from('invalid-image') }, controller.signal), error => error === reason)
})


test('single-source tool preserves optional diagram relations and rejects incomplete proposals', async () => {
  const { PHOTO_SOURCE_AGENT_TOOLS } = await import('../src/student/photo-study/photo-agent-tools')
  const tool = PHOTO_SOURCE_AGENT_TOOLS.find(item => item.name === 'propose_question_source')!
  const source = { card: { title: '已知三角形ABC，求角A', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, answerStatus: 'blank', complete: true, missing: [], diagramDescription: 'AB=AC，角B=50度' }
  assert.deepEqual(tool.decode(source), source)
  assert.equal(tool.decode({ ...source, missing: ['角B不清楚'] }), null)
  assert.equal(tool.decode({ ...source, correctAnswer: '80度' }), null)
})
