import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Only fixed categories may reach Actions logs. Never echo provider text.
export function classifySpeechProbeFailure(body) {
  let error
  try { error = JSON.parse(body)?.error } catch { return 'non_json_response' }
  const codes = new Set(['invalid_gateway_response', 'unsupported_audio_format', 'upstream_unavailable', 'upstream_rejected', 'upstream_timeout', 'speech_not_configured', 'upstream_rate_limited', 'unauthorized'])
  if (!codes.has(error?.code)) return 'unknown_error'
  if (error.code === 'invalid_gateway_response' && typeof error.message === 'string') {
    const riff = /^WAV RIFF length mismatch: declared=(\d{1,10}), actual=(\d{1,10})$/.exec(error.message)
    if (riff) return `invalid_gateway_response:riff_length:declared=${riff[1]}:actual=${riff[2]}`
    const chunk = /^WAV chunk length mismatch: declared=(\d{1,10}), available=(\d{1,10})$/.exec(error.message)
    if (chunk) return `invalid_gateway_response:chunk_length:declared=${chunk[1]}:available=${chunk[2]}`
  }
  const details = new Map([
    ['Upstream speech audio is not WAV', 'not_wav'],
    ['Upstream speech WAV is truncated or malformed', 'wav_length_or_chunk_mismatch'],
    ['Upstream speech audio has no WAV format or data chunk', 'wav_missing_chunks'],
    ['Upstream speech service returned invalid JSON', 'invalid_provider_json'],
    ['Upstream speech service returned no audio', 'missing_audio_url'],
    ['Upstream speech service returned an invalid audio URL', 'invalid_audio_url'],
    ['Upstream speech audio is unavailable', 'audio_download_failed'],
    ['Upstream speech service is unavailable', 'speech_request_failed'],
  ])
  return error.code + (details.has(error.message) ? ':' + details.get(error.message) : '')
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { console.error('speech_probe_failure=' + classifySpeechProbeFailure(readFileSync(process.argv[2], 'utf8'))) }
  catch { console.error('speech_probe_failure=unreadable_response') }
}
