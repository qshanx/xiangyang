import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'

const upstreamPort = 32107
const gatewayPort = 32108
const gatewaySecret = 'prototype-gateway-secret'
const providerKey = 'prototype-provider-key'
const received = []

const upstream = createServer(async (request, response) => {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  received.push({
    authorization: request.headers.authorization,
    model: body.model,
    stream: body.stream,
  })

  if (body.stream) {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    response.write('data: {"choices":[{"delta":{"content":"连"}}]}\n\n')
    setTimeout(() => {
      response.write('data: {"choices":[{"delta":{"content":"接成功"}}]}\n\n')
      response.end('data: [DONE]\n\n')
    }, 20)
    return
  }

  response.writeHead(200, { 'Content-Type': 'application/json' })
  response.end(
    JSON.stringify({
      model: body.model,
      choices: [{ message: { content: '连接成功' } }],
    }),
  )
})
upstream.listen(upstreamPort, '127.0.0.1')
await once(upstream, 'listening')

const gateway = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('.', import.meta.url),
  env: {
    ...process.env,
    HOST: '127.0.0.1',
    PORT: String(gatewayPort),
    GATEWAY_SECRET: gatewaySecret,
    DEEPSEEK_API_KEY: providerKey,
    DEEPSEEK_BASE_URL: `http://127.0.0.1:${upstreamPort}/v1/chat/completions`,
    DEEPSEEK_MODEL: 'deepseek-chat',
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
await once(gateway.stdout, 'data')

try {
  const health = await fetch(`http://127.0.0.1:${gatewayPort}/health`)
  if (health.status !== 200) throw new Error('Health check failed')

  const unauthorized = await fetch(
    `http://127.0.0.1:${gatewayPort}/v1/chat/completions`,
    { method: 'POST' },
  )
  if (unauthorized.status !== 401) throw new Error('Auth check failed')

  const standard = await fetch(
    `http://127.0.0.1:${gatewayPort}/v1/chat/completions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${gatewaySecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'client-model-is-not-trusted',
        messages: [{ role: 'user', content: '测试连接' }],
      }),
    },
  )
  const standardBody = await standard.json()
  if (standardBody.choices[0].message.content !== '连接成功') {
    throw new Error('Standard forwarding failed')
  }

  const streaming = await fetch(
    `http://127.0.0.1:${gatewayPort}/v1/chat/completions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${gatewaySecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'client-model-is-not-trusted',
        messages: [{ role: 'user', content: '测试流式连接' }],
        stream: true,
      }),
    },
  )
  const streamBody = await streaming.text()
  if (
    !streamBody.includes('"content":"连"') ||
    !streamBody.includes('"content":"接成功"') ||
    !streamBody.includes('[DONE]')
  ) {
    throw new Error('Streaming forwarding failed')
  }

  if (
    received.length !== 2 ||
    received.some(
      (item) =>
        item.authorization !== `Bearer ${providerKey}` ||
        item.model !== 'deepseek-chat',
    )
  ) {
    throw new Error('Credential replacement or model enforcement failed')
  }

  console.log(
    JSON.stringify({
      health: 'passed',
      unauthorized: 'passed',
      standardForwarding: 'passed',
      streamingForwarding: 'passed',
      providerCredentialReplacement: 'passed',
      enforcedModel: 'deepseek-chat',
    }),
  )
} finally {
  gateway.kill('SIGTERM')
  upstream.close()
}
