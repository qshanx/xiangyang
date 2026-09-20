import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'

const upstreamPort = 32120
const litellmPort = 32121
const containerName = 'xiangyang-litellm-contract-test'
const serviceKey = 'litellm-contract-service-key'
const providerKey = 'litellm-contract-provider-key'
const image = 'ghcr.io/berriai/litellm@sha256:20b5044b619055374061a6d5b7b08754cad75aeabbf82ddf4f69cc0cf80ddaf4'
const configPath = new URL('./litellm-container-test-config.yaml', import.meta.url).pathname
let received
let upstream
let container

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], ...options })
    let output = ''
    child.stdout.on('data', chunk => { output += chunk })
    child.stderr.on('data', chunk => { output += chunk })
    child.on('error', reject)
    child.on('exit', code => code === 0 ? resolve(output) : reject(new Error(`${command} ${args[0]} failed (${code}): ${output}`)))
  })
}

async function waitForGateway() {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${litellmPort}/health/liveliness`)
      if (response.ok) return
    } catch {
      // The container is still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error('LiteLLM container did not become healthy within 30 seconds')
}

try {
  upstream = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    received = {
      path: request.url,
      authorization: request.headers.authorization,
      body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
    }
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({
      id: 'chatcmpl-contract',
      object: 'chat.completion',
      model: 'coach-actual',
      choices: [{ index: 0, message: { role: 'assistant', content: 'LiteLLM 容器连接成功' }, finish_reason: 'stop' }],
    }))
  })
  upstream.listen(upstreamPort, '0.0.0.0')
  await once(upstream, 'listening')

  await run('docker', ['rm', '--force', containerName]).catch(() => undefined)
  container = spawn('docker', [
    'run', '--rm', '--name', containerName,
    '--publish', `127.0.0.1:${litellmPort}:4000`,
    '--volume', `${configPath}:/app/litellm-config.yaml:ro`,
    '--env', `LITELLM_SERVICE_KEY=${serviceKey}`,
    '--env', `LITELLM_TEST_PROVIDER_KEY=${providerKey}`,
    '--env', `LITELLM_TEST_UPSTREAM_URL=http://host.docker.internal:${upstreamPort}/v1`,
    image,
    '--config', '/app/litellm-config.yaml', '--port', '4000',
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  container.on('error', error => { throw error })
  await waitForGateway()

  const response = await fetch(`http://127.0.0.1:${litellmPort}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'coach-main', messages: [{ role: 'user', content: '请讲解这道题' }] }),
  })
  const body = await response.json()
  if (
    response.status !== 200
    || body.choices?.[0]?.message?.content !== 'LiteLLM 容器连接成功'
    || received?.path !== '/v1/chat/completions'
    || received?.authorization !== `Bearer ${providerKey}`
    || received?.body?.model !== 'coach-actual'
  ) {
    throw new Error('LiteLLM container alias, authentication, or forwarding contract failed')
  }

  console.log(JSON.stringify({ litellmContainer: 'passed' }))
} finally {
  container?.kill('SIGTERM')
  await run('docker', ['rm', '--force', containerName]).catch(() => undefined)
  upstream?.close()
}
