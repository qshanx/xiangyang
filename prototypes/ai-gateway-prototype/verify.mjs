import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'

const primaryPort = 32107
const fallbackPort = 32109
const gatewayPort = 32108
const gatewaySecret = 'prototype-gateway-secret'
const primaryKey = 'prototype-primary-provider-key'
const fallbackKey = 'prototype-fallback-provider-key'
const received = []

function createUpstream(name, port) {
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    received.push({
      name,
      authorization: request.headers.authorization,
      model: body.model,
      stream: body.stream,
      apiKey: body.apiKey,
      providerKey: body.providerKey,
    })

    if (body.model === 'timeout-model') {
      setTimeout(() => {
        if (!response.destroyed) response.end()
      }, 120)
      return
    }

    if (name === 'primary' && body.messages?.[0]?.content === '触发回退') {
      response.writeHead(503, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ error: 'temporary provider failure' }))
      return
    }

    if (name === 'primary' && body.messages?.[0]?.content === '上游拒绝') {
      response.writeHead(400, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ error: 'provider rejected request' }))
      return
    }

    if (body.stream) {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' })
      response.write('data: {"choices":[{"delta":{"content":"连"}}]}\n\n')
      setTimeout(() => {
        if (response.destroyed) return
        response.write('data: {"choices":[{"delta":{"content":"接成功"}}]}\n\n')
        response.end('data: [DONE]\n\n')
      }, 20)
      return
    }

    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({
      model: body.model,
      choices: [{ message: { content: `${name} 连接成功` } }],
    }))
  })
  server.listen(port, '127.0.0.1')
  return server
}

let primary
let fallback
let gateway

async function gatewayRequest(body, authorization = `Bearer ${gatewaySecret}`) {
  return fetch(`http://127.0.0.1:${gatewayPort}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

try {
  primary = createUpstream('primary', primaryPort)
  fallback = createUpstream('fallback', fallbackPort)
  await Promise.all([once(primary, 'listening'), once(fallback, 'listening')])

  gateway = spawn(process.execPath, ['server.mjs'], {
    cwd: new URL('.', import.meta.url),
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(gatewayPort),
      GATEWAY_SECRET: gatewaySecret,
      PRIMARY_PROVIDER_KEY: primaryKey,
      FALLBACK_PROVIDER_KEY: fallbackKey,
      PRIMARY_URL: `http://127.0.0.1:${primaryPort}/v1/chat/completions`,
      FALLBACK_URL: `http://127.0.0.1:${fallbackPort}/v1/chat/completions`,
      AI_GATEWAY_DEFAULT_MODEL_ALIAS: 'teacher-primary',
      AI_GATEWAY_TIMEOUT_MS: '50',
      AI_GATEWAY_MODEL_ROUTES: JSON.stringify({
        'teacher-primary': {
          model: 'primary-model',
          endpointEnv: 'PRIMARY_URL',
          apiKeyEnv: 'PRIMARY_PROVIDER_KEY',
          fallbackAlias: 'teacher-fallback',
        },
        'teacher-fallback': {
          model: 'fallback-model',
          endpointEnv: 'FALLBACK_URL',
          apiKeyEnv: 'FALLBACK_PROVIDER_KEY',
        },
        'timeout-only': {
          model: 'timeout-model',
          endpointEnv: 'PRIMARY_URL',
          apiKeyEnv: 'PRIMARY_PROVIDER_KEY',
        },
      }),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await Promise.race([
    once(gateway.stdout, 'data'),
    once(gateway, 'exit').then(([code]) => {
      throw new Error(`Gateway exited before ready (code=${code})`)
    }),
  ])

  const health = await fetch(`http://127.0.0.1:${gatewayPort}/health`)
  const healthBody = await health.json()
  if (health.status !== 200 || !healthBody.models.includes('teacher-primary')) {
    throw new Error('Health capability response failed')
  }

  const unauthorized = await gatewayRequest({ messages: [] }, 'Bearer wrong-secret')
  const unauthorizedBody = await unauthorized.json()
  if (unauthorized.status !== 401 || unauthorizedBody.error?.code !== 'unauthorized') {
    throw new Error('Authentication error contract failed')
  }

  const unknownModel = await gatewayRequest({
    model: 'client-model-is-not-trusted',
    messages: [{ role: 'user', content: '测试连接' }],
  })
  const unknownModelBody = await unknownModel.json()
  if (unknownModel.status !== 400 || unknownModelBody.error?.code !== 'model_not_available') {
    throw new Error('Model alias allowlist failed')
  }

  const standard = await gatewayRequest({
    model: 'teacher-primary',
    messages: [{ role: 'user', content: '测试连接' }],
    apiKey: 'client-key-must-not-pass-through',
    providerKey: 'client-provider-key-must-not-pass-through',
  })
  const standardBody = await standard.json()
  if (standardBody.choices?.[0]?.message?.content !== 'primary 连接成功') {
    throw new Error('Standard forwarding failed')
  }

  const defaultAlias = await gatewayRequest({
    messages: [{ role: 'user', content: '默认别名' }],
  })
  if ((await defaultAlias.json()).model !== 'primary-model') {
    throw new Error('Default model alias failed')
  }

  const beforeFallback = received.length
  const fallbackResponse = await gatewayRequest({
    model: 'teacher-primary',
    messages: [{ role: 'user', content: '触发回退' }],
  })
  const fallbackBody = await fallbackResponse.json()
  const fallbackCalls = received.slice(beforeFallback)
  if (
    fallbackBody.choices?.[0]?.message?.content !== 'fallback 连接成功' ||
    fallbackCalls.length !== 2 ||
    fallbackCalls[0].model !== 'primary-model' ||
    fallbackCalls[1].model !== 'fallback-model'
  ) {
    throw new Error('Fallback routing failed')
  }

  const fallbackCount = received.filter(item => item.name === 'fallback').length
  const rejected = await gatewayRequest({
    model: 'teacher-primary',
    messages: [{ role: 'user', content: '上游拒绝' }],
  })
  const rejectedBody = await rejected.json()
  if (
    rejected.status !== 502 ||
    rejectedBody.error?.code !== 'upstream_rejected' ||
    received.filter(item => item.name === 'fallback').length !== fallbackCount
  ) {
    throw new Error('Provider rejection contract failed')
  }

  const timedOut = await gatewayRequest({
    model: 'timeout-only',
    messages: [{ role: 'user', content: '超时测试' }],
  })
  const timedOutBody = await timedOut.json()
  if (timedOut.status !== 504 || timedOutBody.error?.code !== 'upstream_timeout') {
    throw new Error('Timeout contract failed')
  }

  const streaming = await gatewayRequest({
    model: 'teacher-primary',
    messages: [{ role: 'user', content: '测试流式连接' }],
    stream: true,
  })
  const streamBody = await streaming.text()
  if (
    !streamBody.includes('"content":"连"') ||
    !streamBody.includes('"content":"接成功"') ||
    !streamBody.includes('[DONE]')
  ) {
    throw new Error('Streaming forwarding failed')
  }

  if (
    received.some(
      item =>
        (item.name === 'primary' && item.authorization !== `Bearer ${primaryKey}`) ||
        (item.name === 'fallback' && item.authorization !== `Bearer ${fallbackKey}`) ||
        item.apiKey !== undefined ||
        item.providerKey !== undefined,
    )
  ) {
    throw new Error('Credential replacement failed')
  }

  console.log(JSON.stringify({
    health: 'passed',
    authentication: 'passed',
    modelAliasAllowlist: 'passed',
    defaultAlias: 'passed',
    fallback: 'passed',
    providerErrorContract: 'passed',
    timeoutContract: 'passed',
    streaming: 'passed',
    providerCredentialReplacement: 'passed',
  }))
} finally {
  gateway?.kill('SIGTERM')
  primary?.close()
  fallback?.close()
}
