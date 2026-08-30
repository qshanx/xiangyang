import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

// DEMO ONLY: verifies the Gateway's real local-model route without recording
// the generated answer. Ollama ignores the local dummy token.
const scriptsDir = dirname(fileURLToPath(import.meta.url))
const gatewayDir = resolve(scriptsDir, '..')
const gatewayPort = 32119
const gatewaySecret = 'verify-demo-student-v1-ollama-secret'
let gateway

async function waitForReady(child) {
  const [output] = await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(([code]) => { throw new Error(`demo gateway exited early (${code})`) }),
  ])
  assert.match(String(output), /"event":"ready"/)
}

try {
  gateway = spawn(process.execPath, ['server.mjs'], {
    cwd: gatewayDir,
    env: {
      ...process.env,
      HOST: '127.0.0.1', PORT: String(gatewayPort), GATEWAY_SECRET: gatewaySecret,
      DEMO_OLLAMA_URL: 'http://127.0.0.1:11434/v1/chat/completions', DEMO_OLLAMA_TOKEN: 'ollama-local-demo-token',
      AI_GATEWAY_TIMEOUT_MS: '90000', AI_GATEWAY_DEFAULT_MODEL_ALIAS: 'demo-student-v1',
      AI_GATEWAY_MODEL_ROUTES: JSON.stringify({ 'demo-student-v1': { model: 'gemma4:latest', endpointEnv: 'DEMO_OLLAMA_URL', apiKeyEnv: 'DEMO_OLLAMA_TOKEN' } }),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  await waitForReady(gateway)
  const response = await fetch(`http://127.0.0.1:${gatewayPort}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${gatewaySecret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'demo-student-v1',
      messages: [{ role: 'user', content: '请只回答 2+3 等于几？' }],
      max_tokens: 32, temperature: 0, stream: true,
    }),
  })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') || '', /text\/event-stream/)
  const body = await response.text()
  assert.match(body, /data: \[DONE\]/)
  assert.match(body, /"content":"[^"\\n]+/)
  process.stdout.write('DEMO student V1 Ollama SSE gateway verification passed\n')
} finally {
  gateway?.kill('SIGTERM')
}
