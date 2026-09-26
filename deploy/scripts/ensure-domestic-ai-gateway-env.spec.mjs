import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { spawnSync } from 'node:child_process'

const provision = resolve('deploy/scripts/ensure-domestic-ai-gateway-env.cjs')
const sync = resolve('deploy/scripts/sync-domestic-ai-gateway-backend-env.cjs')

test('one DashScope key provisions the domestic gateway and binds only its access secret to the business service', () => {
  const directory = mkdtempSync(join(tmpdir(), 'xiangyang-domestic-gateway-env-'))
  const gateway = join(directory, 'gateway.env')
  const backend = join(directory, 'backend.env')
  try {
    writeFileSync(gateway, 'DASHSCOPE_API_KEY=test-dashscope-key\n')
    writeFileSync(backend, 'DATABASE_URL=postgresql://test\n')
    assert.equal(spawnSync(process.execPath, [provision, gateway]).status, 0)
    const configuredGateway = readFileSync(gateway, 'utf8')
    const secret = configuredGateway.match(/^GATEWAY_SECRET=(.+)$/m)?.[1]
    assert.ok(secret && secret.length >= 32)
    assert.match(configuredGateway, /^DASHSCOPE_OPENAI_CHAT_ENDPOINT=https:\/\/dashscope\.aliyuncs\.com\/compatible-mode\/v1\/chat\/completions$/m)
    assert.equal(spawnSync(process.execPath, [sync, gateway, backend]).status, 0)
    const configuredBackend = readFileSync(backend, 'utf8')
    assert.match(configuredBackend, /^AI_GATEWAY_URL=http:\/\/127\.0\.0\.1:3107$/m)
    assert.match(configuredBackend, new RegExp(`^AI_GATEWAY_SECRET=${secret}$`, 'm'))
    assert.doesNotMatch(configuredBackend, /DASHSCOPE_API_KEY/)
    assert.match(configuredBackend, /^STUDENT_VOICE_INPUT_TEST_ENABLED=true$/m)
    assert.match(configuredBackend, /^STUDENT_VOICE_INPUT_TEST_USER_IDS=\*$/m)
    assert.match(configuredBackend, /^STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT=20$/m)
    writeFileSync(backend, configuredBackend
      .replace('STUDENT_VOICE_INPUT_TEST_ENABLED=true', 'STUDENT_VOICE_INPUT_TEST_ENABLED=false')
      .replace('STUDENT_VOICE_INPUT_TEST_USER_IDS=*', 'STUDENT_VOICE_INPUT_TEST_USER_IDS=7,8')
      .replace('STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT=20', 'STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT=5'))
    assert.equal(spawnSync(process.execPath, [sync, gateway, backend]).status, 0)
    const redeployed = readFileSync(backend, 'utf8')
    assert.match(redeployed, /^STUDENT_VOICE_INPUT_TEST_ENABLED=false$/m)
    assert.match(redeployed, /^STUDENT_VOICE_INPUT_TEST_USER_IDS=7,8$/m)
    assert.match(redeployed, /^STUDENT_VOICE_INPUT_TEST_DAILY_LIMIT=5$/m)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('domestic gateway provisioning fails closed without the one required provider key', () => {
  const directory = mkdtempSync(join(tmpdir(), 'xiangyang-domestic-gateway-env-'))
  try {
    const result = spawnSync(process.execPath, [provision, join(directory, 'gateway.env')], { encoding: 'utf8' })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /缺少 DASHSCOPE_API_KEY/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
