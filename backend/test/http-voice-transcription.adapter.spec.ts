import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { HttpVoiceTranscriptionAdapter } from '../src/learning-core/adapters/ai-gateway/http-voice-transcription.adapter'
import { VoiceTranscriptionError } from '../src/learning-core/ports/voice-transcription.port'

test('explicit no-speech input failures are actionable without exposing gateway messages', async () => {
  for (const status of [422, 401, 429, 503]) {
    const adapter = new HttpVoiceTranscriptionAdapter({ baseUrl: 'http://gateway.test', accessSecret: 'secret' }, async () =>
      new Response(JSON.stringify({ error: { code: 'no_speech', message: 'private upstream detail' } }), { status }))
    await assert.rejects(() => adapter.transcribe({ modelAlias: 'doubao-asr', audio: new Uint8Array([1]), fileName: 'voice.webm', contentType: 'audio/webm', language: 'zh' }), error => {
      assert.ok(error instanceof VoiceTranscriptionError)
      assert.equal(error.code, status === 422 ? 'no_speech' : status >= 500 ? 'upstream_unavailable' : 'upstream_rejected')
      assert.equal(error.message.includes('private'), false)
      if (status === 422) assert.match(error.message, /人声.*麦克风/)
      return true
    })
  }
})

test('gateway health only accepts configured transcription aliases', async () => {
  let request: any
  const adapter = new HttpVoiceTranscriptionAdapter({ baseUrl: 'http://gateway.test', accessSecret: 'secret' }, async (url, options) => {
    request = { url, options }
    return new Response(JSON.stringify({ transcriptionModels: ['student-zh-asr'] }), { status: 200 })
  })

  assert.equal(await adapter.isModelAvailable('student-zh-asr'), true)
  assert.equal(request.url, 'http://gateway.test/health')
  assert.equal(request.options.headers.Authorization, 'Bearer secret')
  assert.equal(await adapter.isModelAvailable('missing-alias'), false)
})

test('unavailable gateway health hides the transcription entry point', async () => {
  const adapter = new HttpVoiceTranscriptionAdapter({ baseUrl: 'http://gateway.test', accessSecret: 'secret' }, async () => new Response('', { status: 503 }))
  assert.equal(await adapter.isModelAvailable('student-zh-asr'), false)
})
