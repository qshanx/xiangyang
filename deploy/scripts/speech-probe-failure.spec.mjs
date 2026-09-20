import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classifySpeechProbeFailure } from './speech-probe-failure.mjs'

test('speech diagnostics distinguish known WAV and download failures', () => {
  assert.equal(classifySpeechProbeFailure(JSON.stringify({ error: { code: 'invalid_gateway_response', message: 'Upstream speech WAV is truncated or malformed' } })), 'invalid_gateway_response:wav_length_or_chunk_mismatch')
  assert.equal(classifySpeechProbeFailure(JSON.stringify({ error: { code: 'upstream_unavailable', message: 'Upstream speech audio is unavailable' } })), 'upstream_unavailable:audio_download_failed')
})
test('speech diagnostics never echo arbitrary provider messages or codes', () => {
  assert.equal(classifySpeechProbeFailure(JSON.stringify({ error: { code: 'upstream_unavailable', message: 'secret-token student-text https://private.invalid' } })), 'upstream_unavailable')
  assert.equal(classifySpeechProbeFailure(JSON.stringify({ error: { code: 'secret-token', message: 'student-text' } })), 'unknown_error')
  assert.equal(classifySpeechProbeFailure('secret-token'), 'non_json_response')
  assert.equal(classifySpeechProbeFailure('null'), 'unknown_error')
})
