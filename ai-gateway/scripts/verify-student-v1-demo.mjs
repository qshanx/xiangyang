import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const scriptsDir = dirname(fileURLToPath(import.meta.url))
const gatewayDir = resolve(scriptsDir, '..')
const gatewayPort = 32117
const upstreamPort = 32118
const gatewaySecret = 'verify-demo-student-v1-secret'
const upstreamToken = 'verify-demo-student-v1-upstream-token'
let upstream
let gateway

function start(command, args, env) {
  return spawn(command, args, { cwd: gatewayDir, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
}

async function waitForListening(child, name) {
  const [output] = await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(([code]) => { throw new Error(`${name} exited early (${code})`) }),
  ])
  assert.match(String(output), /listening|"event":"ready"/i)
}

try {
  upstream = start(process.execPath, [resolve(scriptsDir, 'demo-student-v1-upstream-stub.mjs')], {
    DEMO_UPSTREAM_PORT: String(upstreamPort), DEMO_UPSTREAM_TOKEN: upstreamToken,
  })
  await waitForListening(upstream, 'demo upstream')
  gateway = start(process.execPath, ['server.mjs'], {
    HOST: '127.0.0.1', PORT: String(gatewayPort), GATEWAY_SECRET: gatewaySecret,
    DEMO_UPSTREAM_URL: `http://127.0.0.1:${upstreamPort}/v1/chat/completions`, DEMO_UPSTREAM_TOKEN: upstreamToken,
    AI_GATEWAY_DEFAULT_MODEL_ALIAS: 'demo-student-v1',
    AI_GATEWAY_MODEL_ROUTES: JSON.stringify({ 'demo-student-v1': { model: 'demo-student-v1', endpointEnv: 'DEMO_UPSTREAM_URL', apiKeyEnv: 'DEMO_UPSTREAM_TOKEN' } }),
  })
  await waitForListening(gateway, 'demo gateway')

  const response = await fetch(`http://127.0.0.1:${gatewayPort}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${gatewaySecret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'demo-student-v1', messages: [{ role: 'user', content: '这道题怎么做？' }], stream: true }),
  })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') || '', /text\/event-stream/)
  const stream = await response.text()
  assert.match(stream, /已知条件列出来/)
  assert.match(stream, /data: \[DONE\]/)
  process.stdout.write('DEMO student V1 SSE gateway verification passed\n')
} finally {
  gateway?.kill('SIGTERM')
  upstream?.kill('SIGTERM')
}
