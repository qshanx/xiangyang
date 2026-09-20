import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { gatewayRuntimeConfig } from '../src/learning-core/adapters/ai-gateway/gateway-runtime-config'

test('business service prefers its neutral Gateway address over the legacy foreign address', () => {
  const config = gatewayRuntimeConfig({
    AI_GATEWAY_URL: 'http://127.0.0.1:3107',
    FOREIGN_AI_GATEWAY_URL: 'https://foreign.example.invalid',
    AI_GATEWAY_SECRET: 'gateway-access-secret',
  })

  assert.deepEqual(config, {
    baseUrl: 'http://127.0.0.1:3107',
    accessSecret: 'gateway-access-secret',
    timeoutMs: 45_000,
    ttsTimeoutMs: 28_000,
  })
})

test('business service keeps a TTS-only timeout separate from chat and embeddings', () => {
  const config = gatewayRuntimeConfig({
    AI_GATEWAY_REQUEST_TIMEOUT_MS: '47000',
    AI_GATEWAY_TTS_REQUEST_TIMEOUT_MS: '29000',
  })

  assert.equal(config.timeoutMs, 47_000)
  assert.equal(config.ttsTimeoutMs, 29_000)
})

test('business service preserves the existing foreign Gateway as a migration fallback', () => {
  assert.equal(
    gatewayRuntimeConfig({ FOREIGN_AI_GATEWAY_URL: 'https://foreign.example.invalid' }).baseUrl,
    'https://foreign.example.invalid',
  )
})
