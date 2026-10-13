import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import sharp = require('sharp')
import { createHash } from 'node:crypto'
import { sourceImageData, validatedSourceImageData, MAX_SOURCE_IMAGE_BYTES } from '../src/student/wrong-question-source-image'
import { QuestionCoachingService, newCoaching } from '../src/student/question-coaching/question-coaching.service'

test('真实像素解码拒绝伪造MIME、仅文件头、截断图片与过大尺寸', async () => {
  const png = await sharp({ create: { width: 32, height: 24, channels: 3, background: '#fff' } }).png().toBuffer()
  await assert.rejects(validatedSourceImageData('image/jpeg', png), /真实 JPEG/)
  await assert.rejects(validatedSourceImageData('image/png', png.subarray(0, 8)), /完整读取/)
  await assert.rejects(validatedSourceImageData('image/png', png.subarray(0, 50)), /完整读取/)
  await assert.rejects(validatedSourceImageData('image/png', Buffer.alloc(MAX_SOURCE_IMAGE_BYTES + 1)), /不超过 10MB/)
  const wide = await sharp({ create: { width: 20001, height: 1, channels: 3, background: '#fff' } }).png().toBuffer()
  await assert.rejects(validatedSourceImageData('image/png', wide), /尺寸过大/)
})

test('验证不重编码原图，方向元数据及重试hash保持稳定', async () => {
  const jpeg = await sharp({ create: { width: 80, height: 120, channels: 3, background: '#fff' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer()
  const first = await validatedSourceImageData('image/jpeg', jpeg)
  const replay = await validatedSourceImageData('image/jpeg', jpeg)
  assert.equal(first.data, jpeg)
  assert.equal(first.sha256, createHash('sha256').update(jpeg).digest('hex'))
  assert.deepEqual(first, replay)
  assert.equal((await sharp(first.data).metadata()).orientation, 6)
  assert.equal(sourceImageData('image/jpeg', jpeg).sha256, first.sha256)
})

test('辅导附件接受2MiB以上真实图片，保留既有请求重放且非法像素不调用模型', async () => {
  // Deterministic lossless RGB noise is intentionally above the old 2MiB gate.
  const pixels = Buffer.alloc(1024 * 1024 * 3)
  let seed = 17
  for (let index = 0; index < pixels.length; index++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; pixels[index] = seed & 255 }
  const png = await sharp(pixels, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toBuffer()
  assert.ok(png.length > 2 * 1024 * 1024 && png.length < MAX_SOURCE_IMAGE_BYTES)
  let state: any = newCoaching(), modelCalls = 0, writes = 0
  const row = () => ({ target: { kind: 'photo-session', id: 'synthetic-photo-session' }, coachingState: state, question: { title: '合成题', type: 'short_answer', options: [], knowledgePoints: [] }, uploadCoachCard: {}, photoStudyOrigin: true, readTraining: async () => null, readConversation: async () => null })
  const store: any = { load: async () => row(), saveImageAndState: async (_user: number, _target: unknown, _image: unknown, _previous: unknown, next: any) => { state = next; writes++ } }
  const coach: any = { readCoachingImage: async () => { modelCalls++; return { transcription: '合成过程', reply: '已保存' } } }
  const service = new QuestionCoachingService(store, coach)
  const target: any = { kind: 'photo-session', id: 'synthetic-photo-session' }
  const body = { version: 0, requestId: 'synthetic-image-request', message: '检查过程' }
  await service.coachingImage(8, target, { path: '', mimetype: 'image/png', buffer: png }, body)
  await service.coachingImage(8, target, { path: '', mimetype: 'image/png', buffer: png }, body)
  assert.equal(modelCalls, 1); assert.equal(writes, 1)
  await assert.rejects(service.coachingImage(8, target, { path: '', mimetype: 'image/png', buffer: png.subarray(0, 50) }, { version: 1, requestId: 'invalid-image-request' }), /完整读取/)
  assert.equal(modelCalls, 1)
})
