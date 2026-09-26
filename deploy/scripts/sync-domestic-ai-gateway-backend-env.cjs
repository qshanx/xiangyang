#!/usr/bin/env node

const fs = require('node:fs')
const path = require('node:path')

const [gatewayEnvPath, backendEnvPath] = process.argv.slice(2)
if (!gatewayEnvPath || !backendEnvPath || !path.isAbsolute(gatewayEnvPath) || !path.isAbsolute(backendEnvPath)) {
  throw new Error('usage: sync-domestic-ai-gateway-backend-env.cjs <absolute-gateway-env-path> <absolute-backend-env-path>')
}

function readValues(file) {
  const values = new Map()
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/)
    if (match) values.set(match[1], match[2])
  }
  return values
}

const gateway = readValues(gatewayEnvPath)
const gatewaySecret = gateway.get('GATEWAY_SECRET')
if (!gatewaySecret) throw new Error('国内 AI 网关缺少 GATEWAY_SECRET')

const source = fs.readFileSync(backendEnvPath, 'utf8')
const backend = readValues(backendEnvPath)
const updates = new Map([
  ['AI_GATEWAY_URL', 'http://127.0.0.1:3107'],
  ['AI_GATEWAY_SECRET', gatewaySecret],
  ['AI_GATEWAY_TTS_MODEL_ALIAS', 'student-en-gb'],
  ['AI_GATEWAY_TTS_REQUEST_TIMEOUT_MS', '28000'],
])
// Initial rollout authorized in #877. Never reopen an operator-disabled
// feature or overwrite an existing audience/quota during a later deployment.
for (const [key, value] of [
  ['STUDENT_VOICE_INPUT_TEST_ENABLED', 'true'],
  ['STUDENT_VOICE_INPUT_TEST_USER_IDS', '*'],
  ['STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT', '20'],
]) {
  if (!backend.has(key)) updates.set(key, value)
}
const seen = new Set()
const lines = source.split(/\r?\n/).map(line => {
  const match = line.match(/^([A-Z][A-Z0-9_]*)=/)
  if (!match || !updates.has(match[1])) return line
  seen.add(match[1])
  return `${match[1]}=${updates.get(match[1])}`
})
for (const [key, value] of updates) {
  if (!seen.has(key)) lines.push(`${key}=${value}`)
}
fs.writeFileSync(backendEnvPath, `${lines.filter((line, index, all) => line || index < all.length - 1).join('\n')}\n`, { mode: 0o600 })
fs.chmodSync(backendEnvPath, 0o600)
console.log('国内业务服务已绑定本机 AI 网关。')
