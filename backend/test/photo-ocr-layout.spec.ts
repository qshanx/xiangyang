import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { OcrService } from '../src/ocr/ocr.service'

test('photo OCR consumes the serialized provider contract without inventing missing coordinates', async t => {
  const { photoLayout } = require('../../ocr-service/photo-layout')
  const schema = require('../../ocr-service/photo-layout.schema.json')
  const Ajv = require('ajv')
  const valid = new Ajv().compile(schema)
  let layout = photoLayout([{ text: '(1) source', confidence: 0.95, rect: { x: 0.1, y: 0.2, width: 0.3, height: 0.05 } }])
  assert.equal(valid(layout), true, JSON.stringify(valid.errors))
  let calls = 0
  const server = createServer(async (req, res) => {
    calls++
    assert.equal(req.method, 'POST'); assert.equal(req.url, '/ocr')
    assert.equal(req.headers['x-xiangyang-photo-layout'], '1')
    const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk))
    assert.match(Buffer.concat(chunks).toString(), /name="file"; filename="question.png"/)
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ success: true, pages: 1, text: '(1) source', layout }))
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())))
  const previous = process.env.OCR_SERVICE_URL
  const previousLayout = process.env.PHOTO_LAYOUT_SERVICE_URL
  delete process.env.PHOTO_LAYOUT_SERVICE_URL
  process.env.OCR_SERVICE_URL = `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}/ocr`
  t.after(() => { if (previous === undefined) delete process.env.OCR_SERVICE_URL; else process.env.OCR_SERVICE_URL = previous })
  t.after(() => { if (previousLayout === undefined) delete process.env.PHOTO_LAYOUT_SERVICE_URL; else process.env.PHOTO_LAYOUT_SERVICE_URL = previousLayout })
  const service = new OcrService({} as any, {} as any, {} as any, {} as any)
  const image = { mimeType: 'image/png', data: Buffer.from('synthetic-png-input') }
  assert.deepEqual(await service.recognizeImageLayout(image), layout)
  process.env.PHOTO_LAYOUT_SERVICE_URL = process.env.OCR_SERVICE_URL
  process.env.OCR_SERVICE_URL = 'http://localhost:3090/ocr'
  const isolated = new OcrService({} as any, {} as any, {} as any, {} as any)
  assert.deepEqual(await isolated.recognizeImageLayout(image), layout, 'layout uses the candidate endpoint without changing the legacy endpoint')
  layout = { ...layout, lines: [{ ...layout.lines[0], rect: { x: 990, y: 0, width: 20, height: 20 } }] }
  assert.equal(await service.recognizeImageLayout(image), null, 'out-of-page coordinates cannot become a guessed question')
  const controller = new AbortController(); controller.abort(new Error('left page'))
  await assert.rejects(service.recognizeImageLayout(image, controller.signal), /left page/)
  assert.equal(calls, 3, 'cancelled work never dispatches the image')
})
