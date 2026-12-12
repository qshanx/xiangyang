import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'

let primaryPort
let fallbackPort
let embeddingPort
let speechPort
let dashscopeSpeechPort
let dashscopeAudioPort
let litellmPort
let gatewayPort
let unifiedGatewayPort
const gatewaySecret = 'prototype-gateway-secret'
const primaryKey = 'prototype-primary-provider-key'
const fallbackKey = 'prototype-fallback-provider-key'
const embeddingKey = 'prototype-embedding-provider-key'
const speechKey = 'prototype-speech-provider-key'
const dashscopeSpeechKey = 'prototype-dashscope-speech-provider-key'
const litellmServiceKey = 'prototype-litellm-service-key'
const received = []
const gatewayLogs = []
let dashscopeClip = 0
let cancelSpeechOnDownload

function wav(data) {
  const bytes = Buffer.from(data)
  const result = Buffer.alloc(44 + bytes.length)
  result.write('RIFF', 0)
  result.writeUInt32LE(36 + bytes.length, 4)
  result.write('WAVEfmt ', 8)
  result.writeUInt32LE(16, 16)
  result.writeUInt16LE(1, 20)
  result.writeUInt16LE(1, 22)
  result.writeUInt32LE(24_000, 24)
  result.writeUInt32LE(48_000, 28)
  result.writeUInt16LE(2, 32)
  result.writeUInt16LE(16, 34)
  result.write('data', 36)
  result.writeUInt32LE(bytes.length, 40)
  bytes.copy(result, 44)
  return result
}

function wavData(bytes) {
  const buffer = Buffer.from(bytes)
  if (buffer.subarray(0, 4).toString('ascii') !== 'RIFF' || buffer.subarray(8, 12).toString('ascii') !== 'WAVE') {
    throw new Error('Expected a decodable WAV response')
  }
  const size = buffer.readUInt32LE(40)
  if (44 + size !== buffer.length) throw new Error('Expected a complete WAV data chunk')
  return [...buffer.subarray(44)]
}

function createUpstream(name) {
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (body.model === 'gpt-6.2-sol' && (
      body.max_completion_tokens !== (body.stream ? 256 : 512)
      || ['max_tokens', 'temperature', 'top_p', 'logprobs', 'top_logprobs'].some(field => Object.hasOwn(body, field))
    )) {
      response.writeHead(400, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ error: 'unsupported GPT-6.2 parameters' }))
      return
    }
    received.push({
      name,
      kind: 'chat',
      authorization: request.headers.authorization,
      model: body.model,
      stream: body.stream,
      messages: body.messages,
      apiKey: body.apiKey,
      providerKey: body.providerKey,
    })

    if (body.model === 'timeout-model') {
      setTimeout(() => {
        if (!response.destroyed) response.end()
      }, 1_500)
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
  return server
}

function createEmbeddingUpstream() {
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    received.push({
      name: 'embedding',
      kind: 'embedding',
      authorization: request.headers.authorization,
      model: body.model,
      input: body.input,
      parameters: body.parameters,
      apiKey: body.apiKey,
      providerKey: body.providerKey,
    })
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({
      output: {
        embeddings: body.input.texts.map((_, index) => ({
          text_index: index,
          embedding: index === 0 ? [1, 0] : [0, 1],
        })),
      },
    }))
  })
  return server
}

function createSpeechUpstream() {
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    received.push({
      name: 'speech', kind: 'speech', authorization: request.headers.authorization,
      model: body.model, input: body.input, voice: body.voice, apiKey: body.apiKey, providerKey: body.providerKey,
    })
    response.writeHead(200, { 'Content-Type': 'audio/mpeg' })
    response.end(Buffer.from([1, 2, 3]))
  })
  return server
}

function createDashscopeAudioUpstream() {
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1')
    const clip = Number(url.searchParams.get('clip'))
    received.push({ kind: 'dashscope-audio' })
    const audio = wav([clip, 0])
    if (url.searchParams.has('placeholder')) {
      audio.writeUInt32LE(0x7fffffbf, 4)
      audio.writeUInt32LE(0x7fffffbf - 36, 40)
      if (url.searchParams.get('placeholder') === 'unaligned') {
        response.writeHead(200, { 'Content-Type': 'audio/wav' })
        response.end(audio.subarray(0, audio.length - 1))
        return
      }
      if (url.searchParams.get('placeholder') === 'bad-size') audio.writeUInt32LE(100, 40)
      if (url.searchParams.get('placeholder') === 'bad-format') audio.writeUInt16LE(0, 32)
    }
    response.writeHead(200, { 'Content-Type': url.searchParams.get('unsupported') === '1' ? 'audio/ogg' : 'audio/wav' })
    if (url.searchParams.get('invalid') === '1') {
      response.end(Buffer.from('not-a-wav'))
      return
    }
    if (url.searchParams.get('truncated') === '1') {
      response.end(audio.subarray(0, audio.length - 1))
      return
    }
    if (url.searchParams.get('slow') === '1') {
      response.write(audio.subarray(0, 24))
      cancelSpeechOnDownload?.()
      setTimeout(() => response.end(audio.subarray(24)), 400)
      return
    }
    response.end(audio)
  })
  return server
}

function createDashscopeSpeechUpstream(audioUrl) {
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    received.push({
      name: 'dashscope-speech', kind: 'dashscope-speech', authorization: request.headers.authorization,
      path: request.url, format: body.input?.format, sampleRate: body.input?.sample_rate,
      model: body.model, text: body.input?.text, voice: body.input?.voice, languageType: body.input?.language_type, apiKey: body.apiKey, providerKey: body.providerKey,
    })
    if (body.input?.text?.length > 600 || body.input?.text?.includes('[FAIL_SEGMENT]')) {
      response.writeHead(400, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ code: 'InvalidParameter', message: 'input.text is too long or rejected' }))
      return
    }
    if (body.input?.text?.includes('[RATE_LIMIT]')) {
      response.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '7' })
      response.end(JSON.stringify({ code: 'Throttling', message: 'too many requests' }))
      return
    }
    if (body.input?.text?.includes('[AUTH_401]') || body.input?.text?.includes('[AUTH_403]')) {
      response.writeHead(body.input.text.includes('[AUTH_401]') ? 401 : 403, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ code: 'InvalidApiKey', message: 'raw provider credential detail must not escape' }))
      return
    }
    if (body.input?.text?.includes('[SLOW_BODY]')) {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.write('{"output":{"audio":{"url":"')
      setTimeout(() => response.end(audioUrl + '"}}}'), 400)
      return
    }
    dashscopeClip += 1
    response.writeHead(200, { 'Content-Type': 'application/json' })
    const placeholder = body.input?.text?.match(/\[PLACEHOLDER_([A-Z_]+)\]/)?.[1]
    const audioMode = placeholder ? `&placeholder=${placeholder.toLowerCase().replaceAll('_', '-')}`
      : body.input?.text?.includes('[SLOW_AUDIO]') ? '&slow=1'
      : body.input?.text?.includes('[INVALID_WAV]') ? '&invalid=1'
        : body.input?.text?.includes('[TRUNCATED_WAV]') ? '&truncated=1'
          : body.input?.text?.includes('[UNSUPPORTED_AUDIO]') ? '&unsupported=1' : ''
    response.end(JSON.stringify({ output: { audio: { url: `${audioUrl}?clip=${dashscopeClip}${audioMode}` } } }))
  })
  return server
}

function createLiteLlmUpstream() {
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    const isEmbedding = request.url === '/v1/embeddings'
    received.push({
      name: 'litellm',
      kind: isEmbedding ? 'litellm-embedding' : 'litellm-chat',
      authorization: request.headers.authorization,
      model: body.model,
      input: body.input,
      dimensions: body.dimensions,
      messages: body.messages,
      apiKey: body.apiKey,
      providerKey: body.providerKey,
    })
    response.writeHead(200, { 'Content-Type': 'application/json' })
    if (isEmbedding) {
      response.end(JSON.stringify({
        data: body.input.map((_, index) => ({ index, embedding: index === 0 ? [1, 0] : [0, 1] })),
      }))
      return
    }
    response.end(JSON.stringify({
      model: body.model,
      choices: [{ message: { content: '统一网关连接成功' } }],
    }))
  })
  return server
}

async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return server.address().port
}

async function closeServer(server) {
  if (!server?.listening) return
  await new Promise(resolve => server.close(resolve))
}

async function freePort() {
  const server = createServer()
  const port = await listen(server)
  await closeServer(server)
  return port
}

async function stopProcess(process) {
  if (!process || process.exitCode !== null) return
  const exited = once(process, 'exit')
  process.kill('SIGTERM')
  await exited
}

let primary
let fallback
let embedding
let speech
let dashscopeSpeech
let dashscopeAudio
let litellm
let gateway
let unifiedGateway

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

async function gatewayEmbeddingRequest(body, authorization = `Bearer ${gatewaySecret}`) {
  return fetch(`http://127.0.0.1:${gatewayPort}/v1/embeddings`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

async function gatewaySpeechRequest(body, authorization = `Bearer ${gatewaySecret}`, correlationId, signal) {
  return fetch(`http://127.0.0.1:${gatewayPort}/v1/audio/speech`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
      ...(correlationId ? { 'X-Correlation-ID': correlationId } : {}),
    },
    body: JSON.stringify(body),
    signal,
  })
}

async function unifiedGatewayRequest(path, body, authorization = `Bearer ${gatewaySecret}`) {
  return fetch(`http://127.0.0.1:${unifiedGatewayPort}${path}`, {
    method: 'POST',
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

try {
  primary = createUpstream('primary')
  fallback = createUpstream('fallback')
  embedding = createEmbeddingUpstream()
  speech = createSpeechUpstream()
  dashscopeAudio = createDashscopeAudioUpstream()
  litellm = createLiteLlmUpstream()
  ;[primaryPort, fallbackPort, embeddingPort, speechPort, dashscopeAudioPort, litellmPort] = await Promise.all([
    listen(primary), listen(fallback), listen(embedding), listen(speech), listen(dashscopeAudio), listen(litellm),
  ])
  dashscopeSpeech = createDashscopeSpeechUpstream(`http://127.0.0.1:${dashscopeAudioPort}/audio.mp3`)
  dashscopeSpeechPort = await listen(dashscopeSpeech)
  gatewayPort = await freePort()
  unifiedGatewayPort = await freePort()

  gateway = spawn(process.execPath, ['server.mjs'], {
    cwd: new URL('.', import.meta.url),
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(gatewayPort),
      GATEWAY_SECRET: gatewaySecret,
      PRIMARY_PROVIDER_KEY: primaryKey,
      FALLBACK_PROVIDER_KEY: fallbackKey,
      EMBEDDING_PROVIDER_KEY: embeddingKey,
      SPEECH_PROVIDER_KEY: speechKey,
      // The domestic release has one DashScope credential for chat and TTS.
      // This verifies that the stable public speech alias remains available
      // without an extra TTS-only credential.
      DASHSCOPE_API_KEY: dashscopeSpeechKey,
      DASHSCOPE_TTS_MODEL: '',
      DASHSCOPE_TTS_VOICE: '',
      DASHSCOPE_TTS_API_KEY: '',
      PRIMARY_URL: `http://127.0.0.1:${primaryPort}/v1/chat/completions`,
      FALLBACK_URL: `http://127.0.0.1:${fallbackPort}/v1/chat/completions`,
      EMBEDDING_URL: `http://127.0.0.1:${embeddingPort}/v1/embeddings`,
      SPEECH_URL: `http://127.0.0.1:${speechPort}/v1/audio/speech`,
      BRITISH_SPEECH_URL: `http://127.0.0.1:${dashscopeSpeechPort}/api/v1/services/audio/tts/SpeechSynthesizer`,
      DASHSCOPE_TTS_ENDPOINT: `http://127.0.0.1:${dashscopeSpeechPort}/api/v1/services/aigc/multimodal-generation/generation`,
      AI_GATEWAY_DEFAULT_MODEL_ALIAS: 'teacher-primary',
      AI_GATEWAY_DEFAULT_EMBEDDING_ALIAS: 'textbook-embedding',
      AI_GATEWAY_TIMEOUT_MS: '1000',
      AI_GATEWAY_TTS_TIMEOUT_MS: '120',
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
        'gpt-6-2-sol': {
          model: 'gpt-6.2-sol',
          endpointEnv: 'PRIMARY_URL',
          apiKeyEnv: 'PRIMARY_PROVIDER_KEY',
        },
      }),
      AI_GATEWAY_EMBEDDING_ROUTES: JSON.stringify({
        'textbook-embedding': {
          model: 'text-embedding-v4',
          endpointEnv: 'EMBEDDING_URL',
          apiKeyEnv: 'EMBEDDING_PROVIDER_KEY',
          dimension: 2,
        },
      }),
      AI_GATEWAY_TTS_ROUTES: JSON.stringify({
        'english-speech': {
          provider: 'openai-compatible', model: 'kokoro', voice: 'bf_emma', endpointEnv: 'SPEECH_URL', apiKeyEnv: 'SPEECH_PROVIDER_KEY',
        },
        'british-speech': {
          provider: 'dashscope-audio-tts', model: 'qwen-audio-3.1-tts-flash', voice: 'Emily_v3.1', endpointEnv: 'BRITISH_SPEECH_URL', apiKeyEnv: 'DASHSCOPE_API_KEY',
        },
      }),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  gateway.stdout.on('data', chunk => gatewayLogs.push(chunk.toString()))
  await Promise.race([
    once(gateway.stdout, 'data'),
    once(gateway, 'exit').then(([code]) => {
      throw new Error(`Gateway exited before ready (code=${code})`)
    }),
  ])

  const health = await fetch(`http://127.0.0.1:${gatewayPort}/health`)
  const healthBody = await health.json()
  if (health.status !== 200 || !healthBody.models.includes('teacher-primary')
    || !healthBody.embeddingModels.includes('textbook-embedding') || !healthBody.speechModels.includes('english-speech') || !healthBody.speechModels.includes('student-en-gb')) {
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

  const multimodal = await gatewayRequest({
    model: 'teacher-primary',
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: '识别错题图片' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,cXVlc3Rpb24taW1hZ2U=' } },
      ],
    }],
    apiKey: 'client-key-must-not-pass-through',
  })
  if (multimodal.status !== 200) throw new Error('Multimodal forwarding failed')
  const forwardedMultimodal = received.at(-1)
  if (
    forwardedMultimodal.model !== 'primary-model'
    || forwardedMultimodal.messages?.[0]?.content?.[1]?.image_url?.url !== 'data:image/png;base64,cXVlc3Rpb24taW1hZ2U='
    || forwardedMultimodal.apiKey !== undefined
  ) {
    throw new Error('Multimodal payload or credential replacement failed')
  }

  const embeddingResponse = await gatewayEmbeddingRequest({
    model: 'textbook-embedding',
    input: ['第一段', '第二段'],
    dimension: 2,
    text_type: 'document',
    apiKey: 'client-key-must-not-pass-through',
    providerKey: 'client-provider-key-must-not-pass-through',
  })
  const embeddingBody = await embeddingResponse.json()
  if (
    embeddingResponse.status !== 200
    || JSON.stringify(embeddingBody.data) !== JSON.stringify([
      { index: 0, embedding: [1, 0] },
      { index: 1, embedding: [0, 1] },
    ])
  ) {
    throw new Error('Embedding forwarding failed')
  }

  const unknownEmbedding = await gatewayEmbeddingRequest({
    model: 'unknown-embedding',
    input: ['第一段'],
    dimension: 2,
  })
  const unknownEmbeddingBody = await unknownEmbedding.json()
  if (unknownEmbedding.status !== 400 || unknownEmbeddingBody.error?.code !== 'model_not_available') {
    throw new Error('Embedding alias allowlist failed')
  }

  const speechResponse = await gatewaySpeechRequest({
    model: 'english-speech', input: 'My brother watches TV after dinner.', voice: 'client-selected-voice-must-not-pass-through', locale: 'en-GB',
    apiKey: 'client-key-must-not-pass-through', providerKey: 'client-provider-key-must-not-pass-through',
  }, undefined, 'speech-attempts-direct')
  const speechPayload = new Uint8Array(await speechResponse.arrayBuffer())
  const speechCall = received.find(item => item.kind === 'speech')
  if (
    speechResponse.status !== 200 || speechResponse.headers.get('content-type') !== 'audio/mpeg'
    || JSON.stringify([...speechPayload]) !== JSON.stringify([1, 2, 3])
    || speechCall?.authorization !== `Bearer ${speechKey}` || speechCall?.model !== 'kokoro'
    || speechCall?.input !== 'My brother watches TV after dinner.' || speechCall?.voice !== 'bf_emma' || speechCall?.apiKey !== undefined || speechCall?.providerKey !== undefined
  ) {
    throw new Error('Speech forwarding contract failed')
  }

  const dashscopeSpeechResponse = await gatewaySpeechRequest({
    model: 'student-en-gb', input: 'My brother watches TV after dinner.', locale: 'en-GB',
    apiKey: 'client-key-must-not-pass-through', providerKey: 'client-provider-key-must-not-pass-through', voice: 'Cherry',
  }, undefined, 'speech-contract-1')
  const dashscopeSpeechPayload = new Uint8Array(await dashscopeSpeechResponse.arrayBuffer())
  const dashscopeSpeechCall = received.find(item => item.kind === 'dashscope-speech')
  if (
    dashscopeSpeechResponse.status !== 200 || dashscopeSpeechResponse.headers.get('content-type') !== 'audio/wav'
    || JSON.stringify(wavData(dashscopeSpeechPayload)) !== JSON.stringify([1, 0])
    || dashscopeSpeechCall?.authorization !== `Bearer ${dashscopeSpeechKey}` || dashscopeSpeechCall?.model !== 'qwen-audio-3.1-tts-flash'
    || dashscopeSpeechCall?.text !== 'My brother watches TV after dinner.' || dashscopeSpeechCall?.voice !== 'Emily_v3.1'
    || dashscopeSpeechCall?.path !== '/api/v1/services/audio/tts/SpeechSynthesizer'
    || dashscopeSpeechCall?.format !== 'wav' || dashscopeSpeechCall?.sampleRate !== 24000 || dashscopeSpeechCall?.languageType !== undefined
    || dashscopeSpeechCall?.apiKey !== undefined || dashscopeSpeechCall?.providerKey !== undefined
    || dashscopeSpeechResponse.headers.get('x-correlation-id') !== 'speech-contract-1'
  ) {
    throw new Error('DashScope speech contract failed')
  }

  const dashscopeCallsBeforeBoundaries = received.filter(item => item.kind === 'dashscope-speech').length
  const boundary599 = await gatewaySpeechRequest({ model: 'student-en-gb', input: 'A'.repeat(599), locale: 'en-GB' })
  const boundary600 = await gatewaySpeechRequest({ model: 'student-en-gb', input: 'B'.repeat(600), locale: 'en-GB' })
  const boundary601Text = `${'C'.repeat(299)}. ${'D'.repeat(300)}`
  const boundary601 = await gatewaySpeechRequest({ model: 'student-en-gb', input: boundary601Text, locale: 'en-GB' }, undefined, 'speech-attempts-multi')
  const boundary601Audio = new Uint8Array(await boundary601.arrayBuffer())
  const boundaryCalls = received.filter(item => item.kind === 'dashscope-speech').slice(dashscopeCallsBeforeBoundaries)
  if (
    boundary599.status !== 200 || boundary600.status !== 200 || boundary601.status !== 200
    || boundaryCalls.length !== 4
    || boundaryCalls.some(call => call.text.length > 600 || call.format !== 'wav' || call.sampleRate !== 24000 || call.voice !== 'Emily_v3.1' || call.languageType !== undefined)
    || boundaryCalls.slice(2).map(call => call.text).join(' ').replace(/\s+/g, ' ').trim() !== boundary601Text.replace(/\s+/g, ' ').trim()
    || JSON.stringify(wavData(boundary601Audio)) !== JSON.stringify([4, 0, 5, 0])
  ) {
    throw new Error('DashScope long English text must be segmented and merged as WAV')
  }

  for (const input of ['[PLACEHOLDER_VALID]', '[PLACEHOLDER_VALID] ' + 'word '.repeat(140)]) {
    const result = await gatewaySpeechRequest({ model: 'student-en-gb', input, locale: 'en-GB' })
    const audio = Buffer.from(await result.arrayBuffer())
    if (result.status !== 200 || audio.readUInt32LE(4) + 8 !== audio.length || wavData(audio).length === 0) {
      throw new Error('DashScope placeholder WAV must be returned with actual RIFF/data lengths')
    }
  }

  for (const marker of ['[INVALID_WAV]', '[TRUNCATED_WAV]', '[PLACEHOLDER_UNALIGNED]', '[PLACEHOLDER_BAD_SIZE]', '[PLACEHOLDER_BAD_FORMAT]']) {
    const invalidAudio = await gatewaySpeechRequest({ model: 'student-en-gb', input: marker, locale: 'en-GB' })
    const invalidAudioBody = await invalidAudio.json()
    if (invalidAudio.status !== 502 || invalidAudioBody.error?.code !== 'invalid_gateway_response') {
      throw new Error(`${marker} must be rejected before the Gateway returns successful audio`)
    }
  }
  const unsupportedAudio = await gatewaySpeechRequest({ model: 'student-en-gb', input: '[UNSUPPORTED_AUDIO]', locale: 'en-GB' })
  const unsupportedAudioBody = await unsupportedAudio.json()
  if (unsupportedAudio.status !== 502 || unsupportedAudioBody.error?.code !== 'unsupported_audio_format') {
    throw new Error('unsupported audio and corrupted WAV must remain distinguishable')
  }

  const failOnSecondSegment = `${'E'.repeat(589)}. [FAIL_SEGMENT] ${'F'.repeat(530)}. ${'G'.repeat(560)}.`
  for (const requestId of ['speech-attempts-rejected', 'speech-attempts-retried']) {
    const callsBefore = received.length
    const failedSegment = await gatewaySpeechRequest({
      model: 'student-en-gb', input: failOnSecondSegment, locale: 'en-GB',
    }, undefined, requestId)
    const failedSegmentBody = await failedSegment.json()
    if (failedSegment.status !== 502 || failedSegmentBody.error?.code !== 'upstream_rejected') {
      throw new Error('DashScope segment failure must not return partial audio')
    }
    assert.deepEqual(received.slice(callsBefore).map(call => call.kind), [
      'dashscope-speech', 'dashscope-audio', 'dashscope-speech',
    ])
  }

  const rateLimitedSpeech = await gatewaySpeechRequest({
    model: 'student-en-gb', input: '[RATE_LIMIT] Please read this.', locale: 'en-GB',
  })
  const rateLimitedBody = await rateLimitedSpeech.json()
  if (
    rateLimitedSpeech.status !== 429
    || rateLimitedBody.error?.code !== 'upstream_rate_limited'
    || rateLimitedSpeech.headers.get('retry-after') !== '7'
  ) {
    throw new Error('DashScope rate limits must preserve a stable retry contract')
  }

  for (const marker of ['[AUTH_401]', '[AUTH_403]']) {
    const notConfiguredSpeech = await gatewaySpeechRequest({
      model: 'student-en-gb', input: `${marker} Please read this.`, locale: 'en-GB',
    })
    const notConfiguredBody = await notConfiguredSpeech.json()
    if (
      notConfiguredSpeech.status !== 503
      || notConfiguredBody.error?.code !== 'speech_not_configured'
      || JSON.stringify(notConfiguredBody).includes('raw provider credential detail')
    ) {
      throw new Error(`DashScope ${marker} must become a sanitized speech configuration failure`)
    }
  }

  const speechBodyTimeoutStartedAt = Date.now()
  const bodyTimedOutSpeech = await gatewaySpeechRequest({
    model: 'student-en-gb', input: '[SLOW_BODY] Please read this.', locale: 'en-GB',
  }, undefined, 'speech-attempts-generate-timeout')
  const bodyTimedOutPayload = await bodyTimedOutSpeech.json()
  if (
    bodyTimedOutSpeech.status !== 504
    || bodyTimedOutPayload.error?.code !== 'upstream_timeout'
    || Date.now() - speechBodyTimeoutStartedAt >= 800
  ) {
    throw new Error('The TTS-only total budget must include provider response-body reads')
  }

  const audioBodyTimedOutSpeech = await gatewaySpeechRequest({
    model: 'student-en-gb', input: '[SLOW_AUDIO] Please read this.', locale: 'en-GB',
  }, undefined, 'speech-attempts-download-timeout')
  const audioBodyTimedOutPayload = await audioBodyTimedOutSpeech.json()
  if (audioBodyTimedOutSpeech.status !== 504 || audioBodyTimedOutPayload.error?.code !== 'upstream_timeout') {
    throw new Error('The TTS-only total budget must include audio response-body downloads')
  }
  await new Promise(resolve => setTimeout(resolve, 20))
  const recordedGatewayLogs = gatewayLogs.join('')
  if (!recordedGatewayLogs.includes('"outcome":"timeout"')) {
    throw new Error('Gateway terminal logs must distinguish timeout from generic failures')
  }
  if (!recordedGatewayLogs.includes('"failedStage":"speech_download_body"')) {
    throw new Error('Gateway timeout logs must preserve the audio download-body stage')
  }
  if (!recordedGatewayLogs.includes('"failedStage":"speech_generate"')) {
    throw new Error('Gateway rejection logs must preserve the speech generation stage')
  }
  if (
    recordedGatewayLogs.includes('[SLOW_BODY] Please read this.')
    || recordedGatewayLogs.includes('[SLOW_AUDIO] Please read this.')
    || recordedGatewayLogs.includes(gatewaySecret)
    || recordedGatewayLogs.includes(dashscopeSpeechKey)
  ) {
    throw new Error('Gateway logs must not contain request content or credentials')
  }

  const unknownSpeech = await gatewaySpeechRequest({
    model: 'unknown-speech', input: 'Hello world.', locale: 'en-GB',
  }, undefined, 'speech-attempts-invalid')
  const unknownSpeechBody = await unknownSpeech.json()
  if (unknownSpeech.status !== 400 || unknownSpeechBody.error?.code !== 'model_not_available') {
    throw new Error('Speech model alias allowlist failed')
  }


  const cancelSpeech = new AbortController()
  const callsBeforeCancellation = received.length
  cancelSpeechOnDownload = () => cancelSpeech.abort()
  await assert.rejects(gatewaySpeechRequest({
    model: 'student-en-gb',
    input: `[SLOW_AUDIO] ${'H'.repeat(570)}. ${'I'.repeat(560)}.`,
    locale: 'en-GB',
  }, undefined, 'speech-attempts-cancelled', cancelSpeech.signal), { name: 'AbortError' })
  cancelSpeechOnDownload = undefined
  assert.deepEqual(received.slice(callsBeforeCancellation).map(call => call.kind), [
    'dashscope-speech', 'dashscope-audio',
  ])

  const expectedSpeechAttempts = [
    ['speech-attempts-direct', 'success', undefined, 1, 0],
    ['speech-contract-1', 'success', 1, 1, 1],
    ['speech-attempts-multi', 'success', 2, 2, 2],
    ['speech-attempts-rejected', 'failed', 3, 2, 1],
    ['speech-attempts-retried', 'failed', 3, 2, 1],
    ['speech-attempts-generate-timeout', 'timeout', 1, 1, 0],
    ['speech-attempts-download-timeout', 'timeout', 1, 1, 1],
    ['speech-attempts-invalid', 'failed', undefined, 0, 0],
    ['speech-attempts-cancelled', 'cancelled', 2, 1, 1],
  ]
  let actualSpeechAttempts
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const lines = gatewayLogs.join('').split('\n').slice(0, -1)
    const terminals = lines.filter(line => line.startsWith('{')).map(line => JSON.parse(line))
      .filter(record => record.event === 'gateway_request_finished')
    actualSpeechAttempts = expectedSpeechAttempts.flatMap(([requestId]) =>
      terminals.filter(entry => entry.requestId === requestId).map(entry =>
        [entry.requestId, entry.outcome, entry.speechChunks, entry.speechGenerateAttempts, entry.speechDownloadAttempts]))
    if (actualSpeechAttempts.length >= expectedSpeechAttempts.length) break
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  assert.deepEqual(actualSpeechAttempts, expectedSpeechAttempts, 'speech terminal counts must reflect attempted fetches and appear once per request')

  const defaultAlias = await gatewayRequest({
    messages: [{ role: 'user', content: '默认别名' }],
  })
  if ((await defaultAlias.json()).model !== 'primary-model') {
    throw new Error('Default model alias failed')
  }

  const gpt62Request = {
    model: 'gpt-6-2-sol', messages: [{ role: 'user', content: 'Reply OK.' }],
    max_tokens: 512, temperature: 0.3, top_p: 1, logprobs: true, top_logprobs: 1,
  }
  const gpt62 = await gatewayRequest(gpt62Request)
  const gpt62Body = await gpt62.json()
  if (!gpt62.ok || gpt62Body.model !== 'gpt-6.2-sol' || !gpt62Body.choices?.[0]?.message?.content) {
    throw new Error('GPT-6.2 alias must return content using compatible parameters')
  }
  const gpt62Stream = await gatewayRequest({ ...gpt62Request, max_completion_tokens: 256, stream: true })
  const gpt62StreamBody = await gpt62Stream.text()
  if (!gpt62Stream.ok || gpt62Stream.headers.get('x-ai-route-result') !== 'primary' || received.at(-1)?.model !== 'gpt-6.2-sol'
    || !gpt62StreamBody.includes('接成功') || !gpt62StreamBody.includes('data: [DONE]')) {
    throw new Error('GPT-6.2 alias must preserve the explicit completion budget and finish streaming')
  }

  const beforeFallback = received.length
  const fallbackResponse = await gatewayRequest({
    model: 'teacher-primary',
    messages: [{ role: 'user', content: '触发回退' }],
  })
  const fallbackBody = await fallbackResponse.json()
  const fallbackCalls = received.slice(beforeFallback)
  if (
    fallbackResponse.headers.get('x-ai-route-result') !== 'fallback' ||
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
        (item.name === 'embedding' && item.authorization !== `Bearer ${embeddingKey}`) ||
        item.apiKey !== undefined ||
        item.providerKey !== undefined,
    )
  ) {
    throw new Error('Credential replacement failed')
  }

  unifiedGateway = spawn(process.execPath, ['server.mjs'], {
    cwd: new URL('.', import.meta.url),
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(unifiedGatewayPort),
      GATEWAY_SECRET: gatewaySecret,
      LITELLM_GATEWAY_URL: `http://127.0.0.1:${litellmPort}`,
      LITELLM_SERVICE_KEY: litellmServiceKey,
      AI_GATEWAY_CHAT_BACKEND: 'litellm',
      AI_GATEWAY_LITELLM_CHAT_ALIASES: JSON.stringify(['coach-main']),
      AI_GATEWAY_DEFAULT_MODEL_ALIAS: 'coach-main',
      EMBEDDING_PROVIDER_KEY: embeddingKey,
      EMBEDDING_URL: `http://127.0.0.1:${embeddingPort}/v1/embeddings`,
      AI_GATEWAY_EMBEDDING_ROUTES: JSON.stringify({
        'textbook-embedding': {
          model: 'text-embedding-v4', endpointEnv: 'EMBEDDING_URL', apiKeyEnv: 'EMBEDDING_PROVIDER_KEY', dimension: 2,
        },
      }),
      DASHSCOPE_TTS_API_KEY: dashscopeSpeechKey,
      DASHSCOPE_TTS_MODEL: 'qwen3-tts-flash',
      DASHSCOPE_TTS_VOICE: 'Cherry',
      DASHSCOPE_TTS_ENDPOINT: `http://127.0.0.1:${dashscopeSpeechPort}/api/v1/services/aigc/multimodal-generation/generation`,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await Promise.race([
    once(unifiedGateway.stdout, 'data'),
    once(unifiedGateway, 'exit').then(([code]) => {
      throw new Error(`Unified gateway exited before ready (code=${code})`)
    }),
  ])

  const unifiedHealth = await fetch(`http://127.0.0.1:${unifiedGatewayPort}/health`)
  const unifiedHealthBody = await unifiedHealth.json()
  if (
    unifiedHealth.status !== 200
    || unifiedHealthBody.chatBackend !== 'litellm'
    || JSON.stringify(unifiedHealthBody.models) !== JSON.stringify(['coach-main'])
    || JSON.stringify(unifiedHealthBody.embeddingModels) !== JSON.stringify(['textbook-embedding'])
    || !unifiedHealthBody.speechModels.includes('student-en-gb')
  ) {
    throw new Error('Unified gateway capability health failed')
  }

  const unifiedChat = await unifiedGatewayRequest('/v1/chat/completions', {
    model: 'coach-main',
    messages: [{ role: 'user', content: '请讲解这道题' }],
    apiKey: 'client-key-must-not-pass-through',
  })
  const unifiedChatBody = await unifiedChat.json()
  const unifiedChatCall = received.findLast(item => item.kind === 'litellm-chat')
  if (
    unifiedChat.status !== 200
    || unifiedChatBody.choices?.[0]?.message?.content !== '统一网关连接成功'
    || unifiedChatCall?.authorization !== `Bearer ${litellmServiceKey}`
    || unifiedChatCall?.model !== 'coach-main'
    || unifiedChatCall?.apiKey !== undefined
  ) {
    throw new Error('Unified chat gateway contract failed')
  }

  const unifiedEmbedding = await unifiedGatewayRequest('/v1/embeddings', {
    model: 'textbook-embedding',
    input: ['教材第一段', '教材第二段'],
    dimension: 2,
    text_type: 'document',
  })
  const unifiedEmbeddingBody = await unifiedEmbedding.json()
  const unifiedEmbeddingCall = received.findLast(item => item.kind === 'embedding')
  if (
    unifiedEmbedding.status !== 200
    || JSON.stringify(unifiedEmbeddingBody.data) !== JSON.stringify([
      { index: 0, embedding: [1, 0] },
      { index: 1, embedding: [0, 1] },
    ])
    || unifiedEmbeddingCall?.authorization !== `Bearer ${embeddingKey}`
    || unifiedEmbeddingCall?.model !== 'text-embedding-v4'
    || JSON.stringify(unifiedEmbeddingCall?.input) !== JSON.stringify({ texts: ['教材第一段', '教材第二段'] })
  ) {
    throw new Error('Unified embedding gateway contract failed')
  }

  const unifiedSpeech = await unifiedGatewayRequest('/v1/audio/speech', {
    model: 'student-en-gb', input: 'My brother watches TV after dinner.', locale: 'en-GB',
  })
  const unifiedSpeechPayload = new Uint8Array(await unifiedSpeech.arrayBuffer())
  if (unifiedSpeech.status !== 200 || unifiedSpeech.headers.get('content-type') !== 'audio/wav' || wavData(unifiedSpeechPayload).length !== 2) {
    throw new Error('Unified gateway must retain native TTS adapter contract')
  }
  const legacySpeechCall = received.filter(item => item.kind === 'dashscope-speech').at(-1)
  if (legacySpeechCall.model !== 'qwen3-tts-flash' || legacySpeechCall.voice !== 'Cherry'
    || legacySpeechCall.path !== '/api/v1/services/aigc/multimodal-generation/generation'
    || legacySpeechCall.languageType !== 'English' || legacySpeechCall.format !== undefined) {
    throw new Error('Explicit legacy Qwen TTS routes must retain their original protocol')
  }

  const configuredBritish = await gatewaySpeechRequest({ model: 'british-speech', input: 'Please pass the glass of water.', locale: 'en-GB', voice: 'Cherry' })
  if (configuredBritish.status !== 200 || wavData(new Uint8Array(await configuredBritish.arrayBuffer())).length !== 2) {
    throw new Error('Configured British speech route must return validated WAV')
  }
  const configuredBritishCall = received.filter(item => item.kind === 'dashscope-speech').at(-1)
  if (configuredBritishCall.model !== 'qwen-audio-3.1-tts-flash' || configuredBritishCall.voice !== 'Emily_v3.1'
    || configuredBritishCall.path !== '/api/v1/services/audio/tts/SpeechSynthesizer'
    || configuredBritishCall.format !== 'wav' || configuredBritishCall.sampleRate !== 24000) {
    throw new Error('Configured British route must ignore a client-supplied voice')
  }

  console.log(JSON.stringify({
    health: 'passed',
    authentication: 'passed',
    modelAliasAllowlist: 'passed',
    defaultAlias: 'passed',
    gpt62ChatAndStream: 'passed',
    fallback: 'passed',
    providerErrorContract: 'passed',
    timeoutContract: 'passed',
    streaming: 'passed',
    multimodal: 'passed',
    embedding: 'passed',
    speech: 'passed',
    dashscopeSpeech: 'passed',
    britishSpeech: 'passed',
    dashscopeLongText: 'passed',
    unifiedGateway: 'passed',
    providerCredentialReplacement: 'passed',
  }))
} finally {
  await Promise.all([
    stopProcess(unifiedGateway),
    stopProcess(gateway),
    closeServer(primary),
    closeServer(fallback),
    closeServer(embedding),
    closeServer(speech),
    closeServer(dashscopeSpeech),
    closeServer(dashscopeAudio),
    closeServer(litellm),
  ])
}
