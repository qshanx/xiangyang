import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { EventEmitter } from 'node:events'
import { OcrService } from '../src/ocr/ocr.service'

test('OCR service bypasses fetch header timeout and allows at least 30 minutes', async () => {
  const previousUrl = process.env.OCR_SERVICE_URL
  process.env.OCR_SERVICE_URL = 'http://ocr.test/ocr'

  const service = new OcrService({} as any, {} as any, {} as any, {} as any)
  const tempFile = path.join(os.tmpdir(), `ocr-timeout-${process.pid}.pdf`)
  fs.writeFileSync(tempFile, 'pdf')

  const originalFetch = global.fetch
  global.fetch = async () => { throw new Error('UND_ERR_HEADERS_TIMEOUT') }

  const httpModule = require('node:http')
  const originalRequest = httpModule.request
  let scheduledDelay = 0
  httpModule.request = (_options: any, onResponse: (response: EventEmitter & { statusCode: number }) => void) => {
    const request = new EventEmitter() as EventEmitter & {
      setTimeout: (delay: number, callback: () => void) => void
      write: (_chunk: Buffer) => void
      end: (_chunk?: Buffer) => void
      destroy: (_error?: Error) => void
    }
    request.setTimeout = (delay) => { scheduledDelay = delay }
    request.write = () => undefined
    request.destroy = () => undefined
    request.end = () => {
      const response = new EventEmitter() as EventEmitter & { statusCode: number }
      response.statusCode = 200
      onResponse(response)
      queueMicrotask(() => {
        response.emit('data', Buffer.from(JSON.stringify({ success: true, text: '正文'.repeat(60), pages: 1 })))
        response.emit('end')
      })
    }
    return request
  }

  try {
    await (service as any).callOcrService(tempFile)
    assert.ok(scheduledDelay >= 1_800_000, `expected >= 1800000ms, got ${scheduledDelay}ms`)
  } finally {
    global.fetch = originalFetch
    httpModule.request = originalRequest
    fs.rmSync(tempFile, { force: true })
    if (previousUrl === undefined) delete process.env.OCR_SERVICE_URL
    else process.env.OCR_SERVICE_URL = previousUrl
  }
})
