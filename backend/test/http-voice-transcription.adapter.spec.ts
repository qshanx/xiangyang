import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { HttpVoiceTranscriptionAdapter } from '../src/learning-core/adapters/ai-gateway/http-voice-transcription.adapter'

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
