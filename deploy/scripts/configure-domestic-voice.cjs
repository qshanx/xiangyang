#!/usr/bin/env node
// Called only by the fixed domestic release entry, after its environment backup.
const fs = require('node:fs')
const path = require('node:path')

async function main() {
  const [gatewayPath, backendPath] = process.argv.slice(2)
  if (![gatewayPath, backendPath].every(p => p && path.isAbsolute(p))) throw new Error('Absolute configuration paths required')
  if (process.stdin.isTTY) return
  let raw = ''
  for await (const chunk of process.stdin) {
    raw += chunk
    if (Buffer.byteLength(raw) > 8192) throw new Error('Voice configuration payload too large')
  }
  if (!raw.trim()) return // Existing release callers retain their behavior.
  let input
  try { input = JSON.parse(raw) } catch { throw new Error('Invalid voice configuration payload') }
  if (!input || Array.isArray(input) || typeof input !== 'object'
      || Object.keys(input).some(k => !['audience', 'apiKey'].includes(k))
      || !['keep', 'all', 'off'].includes(input.audience)) throw new Error('Invalid voice configuration options')
  const apiKey = input.apiKey || ''
  if (typeof apiKey !== 'string' || (apiKey && !/^[A-Za-z0-9._-]{16,512}$/.test(apiKey))) throw new Error('Invalid voice credential format')
  const gateway = fs.readFileSync(gatewayPath, 'utf8')
  const backend = fs.readFileSync(backendPath, 'utf8')
  const gatewayUpdates = new Map(), backendUpdates = new Map()
  const value = (text, key) => text.split(/\r?\n/).filter(l => l.startsWith(key + '=')).at(-1)?.slice(key.length + 1)
  if (apiKey) {
    let routes
    try { routes = JSON.parse(value(gateway, 'AI_GATEWAY_TRANSCRIPTION_ROUTES') || '{}') } catch { throw new Error('Invalid existing transcription routes') }
    if (!routes || Array.isArray(routes) || typeof routes !== 'object') throw new Error('Invalid existing transcription routes')
    routes['doubao-asr'] = { provider: 'volcengine-asr', model: 'bigmodel', endpointEnv: 'VOLCENGINE_ASR_ENDPOINT', apiKeyEnv: 'VOLCENGINE_ASR_API_KEY' }
    gatewayUpdates.set('VOLCENGINE_ASR_API_KEY', apiKey)
    gatewayUpdates.set('VOLCENGINE_ASR_ENDPOINT', 'https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash')
    gatewayUpdates.set('AI_GATEWAY_TRANSCRIPTION_ROUTES', JSON.stringify(routes))
  }
  if (input.audience === 'all') {
    if (!apiKey && !value(gateway, 'VOLCENGINE_ASR_API_KEY')) throw new Error('Configure the domestic ASR credential before enabling all students')
    backendUpdates.set('STUDENT_VOICE_INPUT_TEST_ENABLED', 'true')
    backendUpdates.set('STUDENT_VOICE_INPUT_TEST_USER_IDS', '*')
    const limit = Number(value(backend, 'STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT'))
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) backendUpdates.set('STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT', '20')
  } else if (input.audience === 'off') backendUpdates.set('STUDENT_VOICE_INPUT_TEST_ENABLED', 'false')
  function update(file, source, changes) {
    if (!changes.size) return
    const lines = source.split(/\r?\n/).filter(l => !changes.has(l.split('=', 1)[0]))
    const rendered = lines.join('\n').trimEnd() + '\n' + [...changes].map(([k,v]) => `${k}=${v}`).join('\n') + '\n'
    const temp = `${file}.voice-${process.pid}`
    fs.writeFileSync(temp, rendered, { mode: 0o600 })
    fs.renameSync(temp, file)
  }
  update(gatewayPath, gateway, gatewayUpdates)
  update(backendPath, backend, backendUpdates)
  console.log(`国内语音配置：audience=${input.audience}，credential=${apiKey ? 'configured' : 'unchanged'}`)
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
