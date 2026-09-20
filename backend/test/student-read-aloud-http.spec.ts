import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { StudentController } from '../src/student/student.controller'
import { SpeechSynthesisError } from '../src/learning-core/ports/speech-synthesis.port'

test('student read-aloud HTTP contract preserves stable timeout, rate-limit, configuration, and availability codes', async () => {
  const cases = [
    { error: new SpeechSynthesisError('upstream_timeout', 'provider detail'), status: 504, code: 'read_aloud_timeout', retryable: true },
    { error: new SpeechSynthesisError('upstream_rate_limited', 'provider detail', 9), status: 429, code: 'read_aloud_rate_limited', retryable: true, retryAfter: '9' },
    { error: new SpeechSynthesisError('speech_not_configured', 'provider detail'), status: 503, code: 'read_aloud_not_configured', retryable: false },
    { error: new SpeechSynthesisError('unsupported_audio_format', 'provider detail'), status: 503, code: 'read_aloud_unsupported_format', retryable: false },
    { error: new SpeechSynthesisError('upstream_unavailable', 'provider detail'), status: 503, code: 'read_aloud_unavailable', retryable: true },
  ]

  for (const item of cases) {
    const response = new TestResponse()
    const request = Object.assign(new EventEmitter(), { user: { id: 7 }, headers: { 'x-request-id': 'waiter-1' } })
    const controller = createController({ synthesize: async () => { throw item.error } })
    await assert.rejects(
      () => controller.readAloud(31, {}, request, response as any),
      (error: unknown) => {
        assert.ok(error instanceof HttpException)
        assert.equal(error.getStatus(), item.status)
        const body = error.getResponse() as { code: string; message: string; retryable: boolean }
        assert.equal(body.code, item.code)
        assert.equal(body.retryable, item.retryable)
        assert.doesNotMatch(body.message, /provider detail/)
        return true
      },
    )
    assert.equal(response.headers['x-request-id'], 'waiter-1')
    assert.equal(response.headers['retry-after'], item.retryAfter)
  }
})

test('student read-aloud replaces an invalid request correlation id', async () => {
  let options: any
  const response = new TestResponse()
  const request = Object.assign(new EventEmitter(), { user: { id: 7 }, headers: { 'x-request-id': 'invalid id with spaces' } })
  const controller = createController({
    synthesize: async (...args: any[]) => {
      options = args[3]
      return { audio: new Uint8Array([1, 2]), contentType: 'audio/wav', etag: 'audio-etag' }
    },
  })

  await controller.readAloud(31, {}, request, response as any)

  assert.match(response.headers['x-request-id'], /^[a-f0-9-]{36}$/)
  assert.equal(options.requestId, response.headers['x-request-id'])
})

function createController(readAloudService: { synthesize(...args: any[]): Promise<any> }) {
  return new StudentController(
    {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined, undefined, readAloudService as any,
  )
}

class TestResponse extends EventEmitter {
  headers: Record<string, string> = {}
  writableEnded = false
  setHeader(name: string, value: string) { this.headers[name.toLowerCase()] = String(value) }
  end() { this.writableEnded = true; this.emit('finish'); this.emit('close') }
}
