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

test('speech diagnostics run when the immutable release is invoked through current symlink', async () => {
  const { mkdtempSync, writeFileSync, symlinkSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join, resolve } = await import('node:path')
  const { spawnSync } = await import('node:child_process')
  const root = mkdtempSync(join(tmpdir(), 'speech-probe-cli-'))
  try {
    symlinkSync(resolve('deploy/scripts'), join(root, 'current'))
    const body = join(root, 'response.json')
    writeFileSync(body, JSON.stringify({ error: { code: 'invalid_gateway_response', message: 'Upstream speech WAV is truncated or malformed' } }))
    const result = spawnSync(process.execPath, [join(root, 'current/speech-probe-failure.mjs'), body], { encoding: 'utf8' })
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
    assert.equal(result.stderr.trim(), 'speech_probe_failure=invalid_gateway_response:wav_length_or_chunk_mismatch')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('WAV structural diagnostics only emit bounded integer metadata', () => {
  const classify = message => classifySpeechProbeFailure(JSON.stringify({ error: { code: 'invalid_gateway_response', message } }))
  assert.equal(classify('WAV RIFF length mismatch: declared=4294967295, actual=100'), 'invalid_gateway_response:riff_length:declared=4294967295:actual=100')
  assert.equal(classify('WAV chunk length mismatch: declared=4294967295, available=56'), 'invalid_gateway_response:chunk_length:declared=4294967295:available=56')
  assert.equal(classify('WAV RIFF length mismatch: declared=secret, actual=100'), 'invalid_gateway_response')
  assert.equal(classify('WAV RIFF length mismatch: declared=10, actual=100\nsecret'), 'invalid_gateway_response')
})
