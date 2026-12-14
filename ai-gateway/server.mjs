import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'

const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 3107)
const gatewaySecret = process.env.GATEWAY_SECRET || ''
// A 10 MiB image becomes roughly 13.4 MiB after data-URL base64 encoding.
// The existing chat endpoint carries both text and multimodal requests.
const maxBodyBytes = 14 * 1024 * 1024
const upstreamTimeoutMs = readTimeout(process.env.AI_GATEWAY_TIMEOUT_MS, 'AI_GATEWAY_TIMEOUT_MS', 65_000)
const speechTimeoutMs = readTimeout(process.env.AI_GATEWAY_TTS_TIMEOUT_MS, 'AI_GATEWAY_TTS_TIMEOUT_MS', 25_000)
const chatBackend = readChatBackend()
const gatewayBootRevision = randomUUID()
const modelRoutes = loadModelRoutes()
const embeddingRoutes = loadEmbeddingRoutes()
const speechRoutes = loadSpeechRoutes()
const transcriptionRoutes = loadTranscriptionRoutes()

if (!gatewaySecret) {
  throw new Error('GATEWAY_SECRET is required')
}

class GatewayError extends Error {
  constructor(code, status, message, options = {}) {
    super(message)
    this.code = code
    this.status = status
    this.retryAfterSeconds = options.retryAfterSeconds
  }
}

function readTimeout(value, field, defaultValue) {
  if (value === undefined || value === '') return defaultValue
  const timeout = Number(value)
  if (!Number.isInteger(timeout) || timeout < 10 || timeout > 120_000) {
    throw new Error(field + ' must be an integer between 10 and 120000')
  }
  return timeout
}

function readChatBackend() {
  const value = String(process.env.AI_GATEWAY_CHAT_BACKEND || 'direct').trim().toLowerCase()
  if (value !== 'direct' && value !== 'litellm') {
    throw new Error('AI_GATEWAY_CHAT_BACKEND must be direct or litellm')
  }
  return value
}

function readHttpBaseUrl(value, field) {
  const normalized = String(value || '').trim().replace(/\/+$/, '')
  if (!normalized) throw new Error(field + ' is required')
  try {
    const url = new URL(normalized)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('unsupported protocol')
  } catch {
    throw new Error(field + ' must be a valid HTTP(S) URL')
  }
  return normalized
}

function readLiteLlmChatAliases() {
  let aliases
  try {
    aliases = JSON.parse(process.env.AI_GATEWAY_LITELLM_CHAT_ALIASES || '')
  } catch {
    throw new Error('AI_GATEWAY_LITELLM_CHAT_ALIASES must be a JSON array')
  }
  if (!Array.isArray(aliases) || aliases.length === 0 || aliases.some(alias => typeof alias !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(alias))) {
    throw new Error('AI_GATEWAY_LITELLM_CHAT_ALIASES must contain valid model aliases')
  }
  if (new Set(aliases).size !== aliases.length) {
    throw new Error('AI_GATEWAY_LITELLM_CHAT_ALIASES must not contain duplicates')
  }
  return aliases
}

function liteLlmEndpoint(baseUrl, endpoint) {
  return `${baseUrl.endsWith('/v1') ? baseUrl.slice(0, -3) : baseUrl}${endpoint}`
}

function loadLiteLlmChatRoutes() {
  const baseUrl = readHttpBaseUrl(process.env.LITELLM_GATEWAY_URL, 'LITELLM_GATEWAY_URL')
  const providerKey = String(process.env.LITELLM_SERVICE_KEY || '').trim()
  if (!providerKey) throw new Error('LITELLM_SERVICE_KEY is required when AI_GATEWAY_CHAT_BACKEND=litellm')
  const aliases = readLiteLlmChatAliases()
  const routes = new Map(aliases.map(alias => [alias, {
    alias,
    model: alias,
    endpoint: liteLlmEndpoint(baseUrl, '/v1/chat/completions'),
    providerKey,
  }]))
  const defaultAlias = process.env.AI_GATEWAY_DEFAULT_MODEL_ALIAS || aliases[0]
  if (!routes.has(defaultAlias)) {
    throw new Error('AI_GATEWAY_DEFAULT_MODEL_ALIAS must reference a configured LiteLLM chat alias')
  }
  return { isLegacySingleRoute: false, defaultAlias, routes }
}

function secretsMatch(actual, expected) {
  const actualHash = createHash('sha256').update(actual).digest()
  const expectedHash = createHash('sha256').update(expected).digest()
  return timingSafeEqual(actualHash, expectedHash)
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  response.end(JSON.stringify(body))
}

function sendError(response, status, code, message, retryAfterSeconds) {
  if (Number.isInteger(retryAfterSeconds) && retryAfterSeconds > 0) {
    response.setHeader('Retry-After', String(retryAfterSeconds))
  }
  sendJson(response, status, { error: { code, message } })
}

function correlationId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : randomUUID()
}

function retryAfterSeconds(value) {
  const seconds = Number(value)
  return Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600 ? seconds : undefined
}

async function measured(telemetry, stage, operation) {
  const startedAt = Date.now()
  telemetry.stage = stage
  try {
    return await operation()
  } catch (error) {
    telemetry.failedStage = stage
    throw error
  } finally {
    telemetry.stageDurations[stage] = (telemetry.stageDurations[stage] || 0) + Date.now() - startedAt
  }
}

function waitForDrain(response, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      response.off('drain', onDrain)
      response.off('close', onClose)
      signal.removeEventListener('abort', onAbort)
    }
    const onDrain = () => { cleanup(); resolve() }
    const onClose = () => { cleanup(); reject(new Error('Client connection closed')) }
    const onAbort = () => { cleanup(); reject(signal.reason) }
    response.once('drain', onDrain)
    response.once('close', onClose)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

async function readJson(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > maxBodyBytes) {
      throw new GatewayError('request_too_large', 413, 'Request body too large')
    }
    chunks.push(chunk)
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!body || Array.isArray(body) || typeof body !== 'object') {
      throw new Error('Request body must be an object')
    }
    return body
  } catch (error) {
    if (error instanceof GatewayError) throw error
    throw new GatewayError('invalid_request', 400, 'Request body must be valid JSON')
  }
}

function readEnvironmentName(value, field, alias) {
  if (typeof value !== 'string' || !/^[A-Z][A-Z0-9_]*$/.test(value)) {
    throw new Error(`Model route ${alias} requires a valid ${field}`)
  }
  return value
}

function loadModelRoutes() {
  if (chatBackend === 'litellm') return loadLiteLlmChatRoutes()
  const configured = process.env.AI_GATEWAY_MODEL_ROUTES
  if (!configured) {
    const providerKey = process.env.DEEPSEEK_API_KEY || ''
    const endpoint = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1/chat/completions'
    const model = process.env.DEEPSEEK_MODEL || 'deepseek-chat'
    if (!providerKey) throw new Error('DEEPSEEK_API_KEY is required when AI_GATEWAY_MODEL_ROUTES is unset')
    return {
      isLegacySingleRoute: true,
      defaultAlias: model,
      routes: new Map([[model, { alias: model, model, endpoint, providerKey }]]),
    }
  }

  let definitions
  try {
    definitions = JSON.parse(configured)
  } catch {
    throw new Error('AI_GATEWAY_MODEL_ROUTES must be valid JSON')
  }
  if (!definitions || Array.isArray(definitions) || typeof definitions !== 'object') {
    throw new Error('AI_GATEWAY_MODEL_ROUTES must be an object keyed by model alias')
  }

  const routes = new Map()
  for (const [alias, definition] of Object.entries(definitions)) {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(alias)) {
      throw new Error(`Invalid model alias: ${alias}`)
    }
    if (!definition || Array.isArray(definition) || typeof definition !== 'object') {
      throw new Error(`Model route ${alias} must be an object`)
    }
    const model = definition.model
    if (typeof model !== 'string' || model.length === 0) {
      throw new Error(`Model route ${alias} requires a model`)
    }
    const endpointEnv = readEnvironmentName(definition.endpointEnv, 'endpointEnv', alias)
    const apiKeyEnv = readEnvironmentName(definition.apiKeyEnv, 'apiKeyEnv', alias)
    const endpoint = process.env[endpointEnv]
    const providerKey = process.env[apiKeyEnv]
    if (!endpoint || !providerKey) {
      throw new Error(`Model route ${alias} is missing its endpoint or provider credential`)
    }
    try {
      const url = new URL(endpoint)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('unsupported protocol')
    } catch {
      throw new Error(`Model route ${alias} has an invalid endpoint`)
    }
    if (definition.fallbackAlias !== undefined && typeof definition.fallbackAlias !== 'string') {
      throw new Error(`Model route ${alias} has an invalid fallbackAlias`)
    }
    if (definition.disableThinking !== undefined && typeof definition.disableThinking !== 'boolean') {
      throw new Error(`Model route ${alias} has an invalid disableThinking`)
    }
    routes.set(alias, {
      alias,
      model,
      endpoint,
      providerKey,
      fallbackAlias: definition.fallbackAlias,
      disableThinking: definition.disableThinking,
    })
  }

  if (routes.size === 0) throw new Error('AI_GATEWAY_MODEL_ROUTES must contain at least one model alias')
  for (const route of routes.values()) {
    if (route.fallbackAlias && !routes.has(route.fallbackAlias)) {
      throw new Error(`Model route ${route.alias} references an unknown fallback alias`)
    }
  }
  const defaultAlias = process.env.AI_GATEWAY_DEFAULT_MODEL_ALIAS || routes.keys().next().value
  if (!routes.has(defaultAlias)) throw new Error('AI_GATEWAY_DEFAULT_MODEL_ALIAS must reference a configured alias')
  return { isLegacySingleRoute: false, defaultAlias, routes }
}

function loadEmbeddingRoutes() {
  const configured = process.env.AI_GATEWAY_EMBEDDING_ROUTES
  if (!configured) {
    return { defaultAlias: null, routes: new Map() }
  }

  let definitions
  try {
    definitions = JSON.parse(configured)
  } catch {
    throw new Error('AI_GATEWAY_EMBEDDING_ROUTES must be valid JSON')
  }
  if (!definitions || Array.isArray(definitions) || typeof definitions !== 'object') {
    throw new Error('AI_GATEWAY_EMBEDDING_ROUTES must be an object keyed by model alias')
  }

  const routes = new Map()
  for (const [alias, definition] of Object.entries(definitions)) {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(alias)) {
      throw new Error(`Invalid embedding model alias: ${alias}`)
    }
    if (!definition || Array.isArray(definition) || typeof definition !== 'object') {
      throw new Error(`Embedding route ${alias} must be an object`)
    }
    if (typeof definition.model !== 'string' || definition.model.length === 0) {
      throw new Error(`Embedding route ${alias} requires a model`)
    }
    const endpointEnv = readEnvironmentName(definition.endpointEnv, 'endpointEnv', alias)
    const apiKeyEnv = readEnvironmentName(definition.apiKeyEnv, 'apiKeyEnv', alias)
    const endpoint = process.env[endpointEnv]
    const providerKey = process.env[apiKeyEnv]
    const dimension = Number(definition.dimension)
    if (!Number.isInteger(dimension) || dimension < 1 || dimension > 16_384) {
      throw new Error(`Embedding route ${alias} requires a valid dimension`)
    }
    if (!endpoint || !providerKey) {
      throw new Error(`Embedding route ${alias} is missing its endpoint or provider credential`)
    }
    try {
      const url = new URL(endpoint)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('unsupported protocol')
    } catch {
      throw new Error(`Embedding route ${alias} has an invalid endpoint`)
    }
    if (definition.fallbackAlias !== undefined && typeof definition.fallbackAlias !== 'string') {
      throw new Error(`Embedding route ${alias} has an invalid fallbackAlias`)
    }
    routes.set(alias, {
      alias,
      model: definition.model,
      endpoint,
      providerKey,
      dimension,
      fallbackAlias: definition.fallbackAlias,
    })
  }

  for (const route of routes.values()) {
    if (route.fallbackAlias && !routes.has(route.fallbackAlias)) {
      throw new Error(`Embedding route ${route.alias} references an unknown fallback alias`)
    }
    if (route.fallbackAlias && routes.get(route.fallbackAlias).dimension !== route.dimension) {
      throw new Error(`Embedding route ${route.alias} fallback must use the same dimension`)
    }
  }
  const defaultAlias = process.env.AI_GATEWAY_DEFAULT_EMBEDDING_ALIAS || routes.keys().next().value
  if (!routes.has(defaultAlias)) {
    throw new Error('AI_GATEWAY_DEFAULT_EMBEDDING_ALIAS must reference a configured alias')
  }
  return { defaultAlias, routes }
}

function loadSpeechRoutes() {
  const configured = process.env.AI_GATEWAY_TTS_ROUTES
  const routes = new Map()
  if (configured) {
    let definitions
    try {
      definitions = JSON.parse(configured)
    } catch {
      throw new Error('AI_GATEWAY_TTS_ROUTES must be valid JSON')
    }
    if (!definitions || Array.isArray(definitions) || typeof definitions !== 'object') {
      throw new Error('AI_GATEWAY_TTS_ROUTES must be an object keyed by model alias')
    }
    for (const [alias, definition] of Object.entries(definitions)) {
      if (!/^[a-z][a-z0-9-]{0,63}$/.test(alias) || !definition || Array.isArray(definition) || typeof definition !== 'object') {
        throw new Error('Each TTS route requires a valid alias and object definition')
      }
      if (typeof definition.model !== 'string' || !definition.model) throw new Error('TTS route ' + alias + ' requires a model')
      const provider = definition.provider === undefined ? 'openai-compatible' : definition.provider
      if (provider !== 'openai-compatible' && provider !== 'dashscope-qwen-tts' && provider !== 'dashscope-audio-tts') {
        throw new Error('TTS route ' + alias + ' has an unsupported provider')
      }
      if (typeof definition.voice !== 'string' || !definition.voice.trim()) {
        throw new Error('TTS route ' + alias + ' requires a voice')
      }
      const endpointEnv = readEnvironmentName(definition.endpointEnv, 'endpointEnv', alias)
      const apiKeyEnv = readEnvironmentName(definition.apiKeyEnv, 'apiKeyEnv', alias)
      const endpoint = process.env[endpointEnv]
      const providerKey = process.env[apiKeyEnv]
      if (!endpoint || !providerKey) throw new Error('TTS route ' + alias + ' is missing its endpoint or provider credential')
      try {
        const url = new URL(endpoint)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('unsupported protocol')
      } catch {
        throw new Error('TTS route ' + alias + ' has an invalid endpoint')
      }
      routes.set(alias, { alias, provider, model: definition.model, voice: definition.voice.trim(), endpoint, providerKey })
    }
  }
  // A DashScope key covers both Qwen chat and Qwen TTS. Keep the optional
  // dedicated key for future billing isolation, but make the one-key domestic
  // setup work without teaching callers about provider credentials.
  const dashscopeTtsKey = process.env.DASHSCOPE_TTS_API_KEY || process.env.DASHSCOPE_API_KEY
  if (!routes.has('student-en-gb') && dashscopeTtsKey) {
    const model = process.env.DASHSCOPE_TTS_MODEL || 'qwen-audio-3.1-tts-flash'
    const audioTts = model.startsWith('qwen-audio-')
    const legacyPath = '/api/v1/services/aigc/multimodal-generation/generation'
    const speechPath = '/api/v1/services/audio/tts/SpeechSynthesizer'
    let endpoint
    try {
      // Keep a workspace-scoped key on its existing workspace host. Migrate
      // only the known old TTS path, never the host or an arbitrary custom path.
      const url = new URL(process.env.DASHSCOPE_TTS_ENDPOINT || process.env.DASHSCOPE_OPENAI_CHAT_ENDPOINT || 'https://dashscope.aliyuncs.com')
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('unsupported protocol')
      if (!process.env.DASHSCOPE_TTS_ENDPOINT || (audioTts && url.pathname === legacyPath)) {
        url.pathname = audioTts ? speechPath : legacyPath
        url.search = ''
        url.hash = ''
      }
      endpoint = url.toString()
    } catch {
      throw new Error('DASHSCOPE_TTS_ENDPOINT must be a valid HTTP(S) URL')
    }
    routes.set('student-en-gb', {
      alias: 'student-en-gb',
      provider: audioTts ? 'dashscope-audio-tts' : 'dashscope-qwen-tts',
      model,
      voice: process.env.DASHSCOPE_TTS_VOICE || (audioTts ? 'Emily_v3.1' : 'Cherry'),
      endpoint,
      providerKey: dashscopeTtsKey,
    })
  }
  return routes
}

function loadTranscriptionRoutes() {
  const configured = process.env.AI_GATEWAY_TRANSCRIPTION_ROUTES
  if (!configured) return new Map()
  let definitions
  try {
    definitions = JSON.parse(configured)
  } catch {
    throw new Error('AI_GATEWAY_TRANSCRIPTION_ROUTES must be valid JSON')
  }
  if (!definitions || Array.isArray(definitions) || typeof definitions !== 'object') {
    throw new Error('AI_GATEWAY_TRANSCRIPTION_ROUTES must be an object keyed by model alias')
  }
  const routes = new Map()
  for (const [alias, definition] of Object.entries(definitions)) {
    if (!/^[a-z][a-z0-9-]{0,63}$/.test(alias) || !definition || Array.isArray(definition) || typeof definition !== 'object') {
      throw new Error('Each transcription route requires a valid alias and object definition')
    }
    if (typeof definition.model !== 'string' || !definition.model) throw new Error('Transcription route ' + alias + ' requires a model')
    const endpointEnv = readEnvironmentName(definition.endpointEnv, 'endpointEnv', alias)
    const apiKeyEnv = readEnvironmentName(definition.apiKeyEnv, 'apiKeyEnv', alias)
    const endpoint = process.env[endpointEnv]
    const providerKey = process.env[apiKeyEnv]
    if (!endpoint || !providerKey) throw new Error('Transcription route ' + alias + ' is missing its endpoint or provider credential')
    try { readHttpBaseUrl(endpoint, 'Transcription route ' + alias + ' endpoint') } catch { throw new Error('Transcription route ' + alias + ' has an invalid endpoint') }
    const provider = definition.provider || 'openai'
    if (!['openai', 'volcengine-asr'].includes(provider)) throw new Error('Unsupported transcription provider')
    routes.set(alias, { alias, model: definition.model, endpoint, providerKey, provider })
  }
  return routes
}

function resolveRoute(body) {
  if (modelRoutes.isLegacySingleRoute) {
    return modelRoutes.routes.get(modelRoutes.defaultAlias)
  }
  const alias = body.model === undefined ? modelRoutes.defaultAlias : body.model
  if (typeof alias !== 'string' || !modelRoutes.routes.has(alias)) {
    throw new GatewayError('model_not_available', 400, 'The requested model alias is not available')
  }
  return modelRoutes.routes.get(alias)
}

function resolveEmbeddingRoute(body) {
  const alias = body.model === undefined ? embeddingRoutes.defaultAlias : body.model
  if (typeof alias !== 'string' || !embeddingRoutes.routes.has(alias)) {
    throw new GatewayError('model_not_available', 400, 'The requested embedding model alias is not available')
  }
  return embeddingRoutes.routes.get(alias)
}

function resolveSpeechRoute(body) {
  if (typeof body.model !== 'string' || !speechRoutes.has(body.model)) {
    throw new GatewayError('model_not_available', 400, 'The requested speech model alias is not available')
  }
  return speechRoutes.get(body.model)
}

function resolveTranscriptionRoute(body) {
  if (typeof body.model !== 'string' || !transcriptionRoutes.has(body.model)) {
    throw new GatewayError('model_not_available', 400, 'The requested transcription model alias is not available')
  }
  return transcriptionRoutes.get(body.model)
}

function sanitizeRequestBody(body, route) {
  const { apiKey, api_key, providerKey, provider_key, authorization, ...sanitized } = body
  if (/^gpt-6\.2-(sol|astra)$/.test(route.model)) {
    const { max_tokens, temperature, top_p, logprobs, top_logprobs, ...compatible } = sanitized
    return { ...compatible, model: route.model, max_completion_tokens: compatible.max_completion_tokens ?? max_tokens }
  }
  return { ...sanitized, model: route.model, ...(route.disableThinking ? { thinking: { type: 'disabled' } } : {}) }
}

function hasToolContext(body) {
  return body.tools !== undefined
    || (Array.isArray(body.messages) && body.messages.some(message => message?.role === 'tool' || message?.tool_calls?.length))
}

function chatRouteRevision(route) {
  // Opaque: provider credentials and endpoint never leave the gateway. Restart invalidates
  // evidence for externally managed routing too (e.g. LiteLLM configuration reloads).
  return createHmac('sha256', gatewaySecret).update(JSON.stringify({ protocol: 1, boot: gatewayBootRevision,
    backend: chatBackend, alias: route.alias, model: route.model, endpoint: route.endpoint,
    credential: route.providerKey, fallbackAlias: route.fallbackAlias, disableThinking: route.disableThinking })).digest('hex')
}

// Only the existing direct text route is costed for this two-question check.
// Peak CNY per million tokens, 2026-12-14, api-docs.deepseek.com/zh-cn/quick_start/pricing/
const checkOutputLimit = 2048
const checkReserveFen = Math.ceil((1048576 * 2 + checkOutputLimit * 8) / 10000)

function assertCheckRoute(route, body) {
  if (chatBackend !== 'direct' || body.model !== 'coach-deepseek' || route.alias !== body.model
    || route.model !== 'deepseek-flash' || route.endpoint !== 'https://api.deepseek.com/v1/chat/completions'
    || route.disableThinking !== true || route.fallbackAlias || checkReserveFen * 2 > 500) {
    throw new GatewayError('check_unavailable', 503, 'Verified coach check route unavailable')
  }
}

async function checkCoachCredit(route, remaining, signal) {
  if (remaining !== 1 && remaining !== 2) throw new GatewayError('invalid_request', 400, 'Invalid check count')
  const unavailable = () => new GatewayError('check_unavailable', 503, 'Coach check unavailable')
  const get = async path => {
    const response = await fetch('https://api.deepseek.com/' + path, {
      headers: { Authorization: `Bearer ${route.providerKey}` }, redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    })
    if (!response.ok) { await discardResponseBody(response); throw unavailable() }
    return response.json()
  }
  const [models, balance] = await Promise.all([get('models'), get('user/balance')])
  const flash = Array.isArray(models?.data) && models.data.find(m => m?.id === route.model && m.object === 'model')
  const cny = Array.isArray(balance?.balance_infos) && balance.balance_infos.filter(b => b?.currency === 'CNY')
  const total = cny.length === 1 && cny[0].total_balance
  if (!flash || !Number.isSafeInteger(flash.context_window) || flash.context_window < checkOutputLimit || flash.context_window > 1048576
    || !Array.isArray(flash.input_modalities) || !flash.input_modalities.includes('text')
    || !Array.isArray(flash.output_modalities) || !flash.output_modalities.includes('text')
    || balance?.is_available !== true || typeof total !== 'string' || !/^\d{1,12}(?:\.\d{1,12})?$/.test(total)) throw unavailable()
  const [whole, fraction = ''] = total.split('.')
  const fen = Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2))
  if (fen < remaining * checkReserveFen) throw unavailable()
  return { routeRevision: chatRouteRevision(route), reserveFen: checkReserveFen }
}

function assertCheckChat(body, headers, revision) {
  const until = Number(headers['x-coach-check-until'])
  if (headers['x-ai-expected-route-revision'] !== revision || !Number.isSafeInteger(until)
    || until <= Date.now() || until > Date.now() + 30 * 60000 || body.stream !== true
    || !Number.isSafeInteger(body.max_tokens) || body.max_tokens < 1 || body.max_tokens > checkOutputLimit
    || Object.keys(body).some(k => !['model', 'stream', 'max_tokens', 'temperature', 'top_p', 'messages'].includes(k))
    || !Array.isArray(body.messages) || ![2, 3].includes(body.messages.length)
    || body.messages.some((m, i) => m?.role !== (i === body.messages.length - 1 ? 'user' : 'system') || typeof m.content !== 'string'
      || !m.content.trim() || Object.keys(m).length !== 2) || Buffer.byteLength(JSON.stringify(body)) > 65536) {
    throw new GatewayError('invalid_request', 400, 'Invalid coach check request')
  }
}

function embeddingRequestBody(body, route) {
  if (!Array.isArray(body.input) || body.input.length === 0 || body.input.some(item => typeof item !== 'string' || item.length === 0)) {
    throw new GatewayError('invalid_request', 400, 'Embedding input must be a non-empty array of strings')
  }
  if (body.dimension !== undefined && body.dimension !== route.dimension) {
    throw new GatewayError('invalid_request', 400, 'Embedding dimension does not match the configured model alias')
  }
  if (body.text_type !== undefined && body.text_type !== 'query' && body.text_type !== 'document') {
    throw new GatewayError('invalid_request', 400, 'Embedding text_type must be query or document')
  }
  return {
    model: route.model,
    input: { texts: body.input },
    parameters: {
      dimension: route.dimension,
      output_type: 'dense',
      text_type: body.text_type || 'document',
    },
  }
}

function isRetryableUpstreamStatus(status) {
  return status === 429 || status >= 500
}

async function discardResponseBody(upstream) {
  try {
    await upstream.body?.cancel()
  } catch {
    // The response is already unusable; no further action is required.
  }
}

async function requestUpstream(route, body, signal, pinned = false, coachCheck = false) {
  const visitedAliases = new Set()
  let activeRoute = route
  const allowFallback = !hasToolContext(body) && !pinned

  while (activeRoute && !visitedAliases.has(activeRoute.alias)) {
    visitedAliases.add(activeRoute.alias)
    let upstream
    try {
      upstream = await fetch(activeRoute.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${activeRoute.providerKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(sanitizeRequestBody(body, activeRoute)),
        ...(coachCheck ? { redirect: 'error' } : {}),
        signal,
      })
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new GatewayError('upstream_timeout', 504, 'Upstream request timed out')
      }
      if (allowFallback && activeRoute.fallbackAlias) {
        activeRoute = modelRoutes.routes.get(activeRoute.fallbackAlias)
        continue
      }
      throw new GatewayError('upstream_unavailable', 502, 'Upstream model is unavailable')
    }

    if (upstream.ok) return { response: upstream, fallback: activeRoute !== route }
    if (allowFallback && isRetryableUpstreamStatus(upstream.status) && activeRoute.fallbackAlias) {
      await discardResponseBody(upstream)
      activeRoute = modelRoutes.routes.get(activeRoute.fallbackAlias)
      continue
    }

    await discardResponseBody(upstream)
    if (isRetryableUpstreamStatus(upstream.status)) {
      throw new GatewayError('upstream_unavailable', 502, 'Upstream model is unavailable')
    }
    throw new GatewayError('upstream_rejected', 502, 'Upstream model rejected the request')
  }

  throw new GatewayError('upstream_unavailable', 502, 'No usable model route is available')
}

async function requestEmbeddingUpstream(route, body, signal) {
  const visitedAliases = new Set()
  let activeRoute = route

  while (activeRoute && !visitedAliases.has(activeRoute.alias)) {
    visitedAliases.add(activeRoute.alias)
    let upstream
    try {
      upstream = await fetch(activeRoute.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${activeRoute.providerKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(embeddingRequestBody(body, activeRoute)),
        signal,
      })
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new GatewayError('upstream_timeout', 504, 'Upstream request timed out')
      }
      if (activeRoute.fallbackAlias) {
        activeRoute = embeddingRoutes.routes.get(activeRoute.fallbackAlias)
        continue
      }
      throw new GatewayError('upstream_unavailable', 502, 'Upstream embedding model is unavailable')
    }

    if (upstream.ok) return { upstream, route: activeRoute }
    if (isRetryableUpstreamStatus(upstream.status) && activeRoute.fallbackAlias) {
      await discardResponseBody(upstream)
      activeRoute = embeddingRoutes.routes.get(activeRoute.fallbackAlias)
      continue
    }

    await discardResponseBody(upstream)
    if (isRetryableUpstreamStatus(upstream.status)) {
      throw new GatewayError('upstream_unavailable', 502, 'Upstream embedding model is unavailable')
    }
    throw new GatewayError('upstream_rejected', 502, 'Upstream embedding model rejected the request')
  }

  throw new GatewayError('upstream_unavailable', 502, 'No usable embedding route is available')
}

function readSpeechInput(body) {
  if (typeof body.input !== 'string' || !body.input.trim() || body.input.length > 6000 || body.locale !== 'en-GB') {
    throw new GatewayError('invalid_request', 400, 'Speech request requires a visible English input and en-GB locale')
  }
  return body.input.trim()
}

function splitDashscopeSpeechText(input) {
  const limit = 600
  const chunks = []
  let remaining = input
  while (remaining.length > limit) {
    let splitAt = 0
    for (let index = limit; index > 0; index -= 1) {
      if (/[.!?;:]/.test(remaining[index - 1]) && (index === remaining.length || /\s/.test(remaining[index]))) {
        splitAt = index
        break
      }
    }
    if (splitAt === 0) {
      for (let index = limit; index > 0; index -= 1) {
        if (/\s/.test(remaining[index - 1])) {
          splitAt = index
          break
        }
      }
    }
    if (splitAt === 0) splitAt = limit
    chunks.push(remaining.slice(0, splitAt).trimEnd())
    remaining = remaining.slice(splitAt).trimStart()
  }
  if (remaining) chunks.push(remaining)
  return chunks
}

function readWav(buffer) {
  const bytes = new Uint8Array(buffer)
  const text = (offset, length) => Buffer.from(bytes.subarray(offset, offset + length)).toString('ascii')
  if (bytes.length < 20 || text(0, 4) !== 'RIFF' || text(8, 4) !== 'WAVE') {
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream speech audio is not WAV')
  }
  const riffLength = new DataView(bytes.buffer, bytes.byteOffset + 4, 4).getUint32(0, true)
  // DashScope can leave this streaming placeholder after the HTTP body completes.
  const placeholder = riffLength === 0x7fffffbf && riffLength + 8 > bytes.length
  if (!placeholder && riffLength + 8 !== bytes.length) {
    throw new GatewayError('invalid_gateway_response', 502, `WAV RIFF length mismatch: declared=${new DataView(bytes.buffer, bytes.byteOffset + 4, 4).getUint32(0, true)}, actual=${bytes.length}`)
  }
  let offset = 12
  let format
  const data = []
  while (offset + 8 <= bytes.length) {
    const id = text(offset, 4)
    let size = new DataView(bytes.buffer, bytes.byteOffset + offset + 4, 4).getUint32(0, true)
    const start = offset + 8
    if (placeholder && id === 'data' && size > bytes.length - start && start + size === riffLength + 8) {
      // Only a terminal PCM data chunk may consume the completed response body.
      const view = format && new DataView(format.buffer, format.byteOffset, format.length)
      const channels = view?.getUint16(2, true)
      const sampleRate = view?.getUint32(4, true)
      const byteRate = view?.getUint32(8, true)
      const alignment = view?.getUint16(12, true)
      const bits = view?.getUint16(14, true)
      if (view?.getUint16(0, true) === 1 && channels > 0 && sampleRate > 0
        && [8, 16, 24, 32].includes(bits) && alignment === channels * bits / 8
        && byteRate === sampleRate * alignment && (bytes.length - start) % alignment === 0) {
        size = bytes.length - start
      }
    }
    const end = start + size
    if (end > bytes.length) {
      throw new GatewayError('invalid_gateway_response', 502, `WAV chunk length mismatch: declared=${size}, available=${bytes.length - start}`)
    }
    if (id === 'fmt ' && size >= 16) format = bytes.slice(start, end)
    if (id === 'data' && size > 0) data.push(bytes.slice(start, end))
    offset = end + (size % 2)
  }
  if (offset !== bytes.length || !format || data.length === 0) {
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream speech audio has no WAV format or data chunk')
  }
  return { format, data }
}

async function mergeWavAudio(buffers, signal) {
  signal.throwIfAborted()
  const waves = buffers.map(readWav)
  const format = waves[0].format
  if (waves.some(wave => wave.format.length !== format.length || wave.format.some((value, index) => value !== format[index]))) {
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream speech audio formats do not match')
  }
  const data = waves.flatMap(wave => wave.data)
  const dataLength = data.reduce((total, chunk) => total + chunk.length, 0)
  const formatPadding = format.length % 2
  const dataPadding = dataLength % 2
  const output = new Uint8Array(12 + 8 + format.length + formatPadding + 8 + dataLength + dataPadding)
  const view = new DataView(output.buffer)
  output.set(Buffer.from('RIFF'), 0)
  view.setUint32(4, output.length - 8, true)
  output.set(Buffer.from('WAVEfmt '), 8)
  view.setUint32(16, format.length, true)
  output.set(format, 20)
  const dataOffset = 20 + format.length + formatPadding
  output.set(Buffer.from('data'), dataOffset)
  view.setUint32(dataOffset + 4, dataLength, true)
  let writeOffset = dataOffset + 8
  for (const chunk of data) {
    signal.throwIfAborted()
    output.set(chunk, writeOffset)
    writeOffset += chunk.length
    await new Promise(resolve => setImmediate(resolve))
  }
  signal.throwIfAborted()
  return output
}

function fetchSpeech(telemetry, kind, url, options) {
  return measured(telemetry, `speech_${kind}`, () => {
    options.signal.throwIfAborted()
    telemetry.speechAttempts[kind] += 1
    return fetch(url, options)
  })
}

async function requestDashscopeSpeechSegment(route, input, signal, telemetry) {
  let synthesis
  try {
    synthesis = await fetchSpeech(telemetry, 'generate', route.endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + route.providerKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: route.model, input: {
        text: input, voice: route.voice,
        ...(route.provider === 'dashscope-audio-tts' ? { format: 'wav', sample_rate: 24000 } : { language_type: 'English' }),
      } }),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw new GatewayError('upstream_timeout', 504, 'Upstream speech request timed out')
    throw new GatewayError('upstream_unavailable', 502, 'Upstream speech service is unavailable')
  }
  if (!synthesis.ok) {
    telemetry.failedStage = 'speech_generate'
    await discardResponseBody(synthesis)
    if (synthesis.status === 401 || synthesis.status === 403) {
      throw new GatewayError('speech_not_configured', 503, 'Upstream speech service is not configured')
    }
    if (synthesis.status === 429) {
      throw new GatewayError('upstream_rate_limited', 429, 'Upstream speech service is rate limited', {
        retryAfterSeconds: retryAfterSeconds(synthesis.headers.get('retry-after')),
      })
    }
    throw new GatewayError(synthesis.status >= 500 ? 'upstream_unavailable' : 'upstream_rejected', 502, 'Upstream speech service rejected the request')
  }

  let payload
  try {
    payload = await measured(telemetry, 'speech_generate_body', () => synthesis.json())
  } catch (error) {
    if (error?.name === 'AbortError') throw new GatewayError('upstream_timeout', 504, 'Upstream speech request timed out')
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream speech service returned invalid JSON')
  }
  const audioUrl = payload?.output?.audio?.url
  if (typeof audioUrl !== 'string' || !audioUrl) {
    telemetry.failedStage = 'speech_generate_body'
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream speech service returned no audio')
  }
  try { new URL(audioUrl) } catch {
    telemetry.failedStage = 'speech_generate_body'
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream speech service returned an invalid audio URL')
  }
  let audio
  try {
    audio = await fetchSpeech(telemetry, 'download', audioUrl, { signal })
  } catch (error) {
    if (error?.name === 'AbortError') throw new GatewayError('upstream_timeout', 504, 'Upstream speech request timed out')
    throw new GatewayError('upstream_unavailable', 502, 'Upstream speech audio is unavailable')
  }
  if (!audio.ok) {
    telemetry.failedStage = 'speech_download'
    await discardResponseBody(audio)
    throw new GatewayError('upstream_unavailable', 502, 'Upstream speech audio is unavailable')
  }
  if (!/^audio\/(?:x-)?wav(?:;|$)/i.test(audio.headers.get('content-type') || '')) {
    telemetry.failedStage = 'speech_download'
    await discardResponseBody(audio)
    throw new GatewayError('unsupported_audio_format', 502, 'Upstream speech audio format is not supported')
  }
  try {
    return new Uint8Array(await measured(telemetry, 'speech_download_body', () => audio.arrayBuffer()))
  } catch (error) {
    if (error?.name === 'AbortError') throw new GatewayError('upstream_timeout', 504, 'Upstream speech request timed out')
    throw new GatewayError('upstream_unavailable', 502, 'Upstream speech audio is unavailable')
  }
}

async function requestDashscopeSpeechUpstream(route, input, signal, telemetry) {
  const chunks = splitDashscopeSpeechText(input)
  telemetry.speechChunks = chunks.length
  const audio = []
  for (const chunk of chunks) audio.push(await requestDashscopeSpeechSegment(route, chunk, signal, telemetry))
  try {
    signal.throwIfAborted()
    if (audio.length === 1) {
      const normalized = await measured(telemetry, 'speech_validate', () => mergeWavAudio(audio, signal))
      return new Response(normalized, { headers: { 'Content-Type': 'audio/wav' } })
    }
    const merged = await measured(telemetry, 'speech_merge', () => mergeWavAudio(audio, signal))
    return new Response(merged, { headers: { 'Content-Type': 'audio/wav' } })
  } catch (error) {
    if (error?.name === 'AbortError') throw new GatewayError('upstream_timeout', 504, 'Upstream speech request timed out')
    throw error
  }
}

async function requestSpeechUpstream(route, body, signal, telemetry) {
  const input = readSpeechInput(body)
  if (route.provider === 'dashscope-qwen-tts' || route.provider === 'dashscope-audio-tts') {
    return requestDashscopeSpeechUpstream(route, input, signal, telemetry)
  }
  let upstream
  try {
    upstream = await fetchSpeech(telemetry, 'generate', route.endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + route.providerKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: route.model, input, voice: route.voice, response_format: 'mp3' }),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw new GatewayError('upstream_timeout', 504, 'Upstream speech request timed out')
    throw new GatewayError('upstream_unavailable', 502, 'Upstream speech service is unavailable')
  }
  if (upstream.ok) return upstream
  telemetry.failedStage = 'speech_generate'
  await discardResponseBody(upstream)
  if (upstream.status === 401 || upstream.status === 403) {
    throw new GatewayError('speech_not_configured', 503, 'Upstream speech service is not configured')
  }
  if (upstream.status === 429) {
    throw new GatewayError('upstream_rate_limited', 429, 'Upstream speech service is rate limited', {
      retryAfterSeconds: retryAfterSeconds(upstream.headers.get('retry-after')),
    })
  }
  throw new GatewayError(upstream.status >= 500 ? 'upstream_unavailable' : 'upstream_rejected', 502, 'Upstream speech service rejected the request')
}

async function requestTranscriptionUpstream(route, body, signal, telemetry) {
  if (typeof body.audio_base64 !== 'string' || !body.audio_base64.trim()) {
    throw new GatewayError('invalid_request', 400, 'Transcription request requires audio_base64')
  }
  const audio = Buffer.from(body.audio_base64, 'base64')
  if (audio.length === 0 || audio.length > 10 * 1024 * 1024) {
    throw new GatewayError('invalid_request', 400, 'Transcription audio must be between 1 byte and 10 MiB')
  }
  const contentType = typeof body.content_type === 'string' ? body.content_type : 'audio/webm'
  if (!['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'].includes(contentType)) {
    throw new GatewayError('invalid_request', 400, 'Unsupported transcription audio type')
  }
  const fileName = typeof body.file_name === 'string' && /^[a-zA-Z0-9._-]{1,96}$/.test(body.file_name)
    ? body.file_name : 'voice.webm'
  const form = new FormData()
  form.set('model', route.model)
  form.set('file', new Blob([audio], { type: contentType }), fileName)
  form.set('language', 'zh')
  const volcengine = route.provider === 'volcengine-asr'
  const headers = volcengine ? {
    'Content-Type': 'application/json',
    'X-Api-Key': route.providerKey,
    'X-Api-Resource-Id': 'volc.bigasr.auc_turbo',
    'X-Api-Request-Id': randomUUID(),
    'X-Api-Sequence': '-1',
  } : { Authorization: 'Bearer ' + route.providerKey }
  const upstreamBody = volcengine ? JSON.stringify({
    user: { uid: 'xiangyang-voice-input' },
    audio: { data: audio.toString('base64') },
    request: { model_name: route.model },
  }) : form
  let upstream
  try {
    upstream = await measured(telemetry, 'transcription_generate', () => fetch(route.endpoint, {
      method: 'POST',
      headers,
      body: upstreamBody,
      signal,
    }))
  } catch (error) {
    if (error?.name === 'AbortError') throw new GatewayError('upstream_timeout', 504, 'Upstream transcription request timed out')
    throw new GatewayError('upstream_unavailable', 502, 'Upstream transcription service is unavailable')
  }
  const businessCode = volcengine ? upstream.headers.get('x-api-status-code') : null
  telemetry.transcriptionHttpStatus = upstream.status
  if (businessCode) telemetry.transcriptionBusinessCode = /^\d{8}$/.test(businessCode) ? businessCode : 'unknown'
  if (volcengine && upstream.ok && ['20000003', '45000002'].includes(businessCode)) {
    await discardResponseBody(upstream)
    throw new GatewayError('no_speech', 422, 'No speech was detected in the recording')
  }
  if (!upstream.ok || (volcengine && businessCode !== '20000000')) {
    await discardResponseBody(upstream)
    throw new GatewayError(upstream.status >= 500 ? 'upstream_unavailable' : 'upstream_rejected', 502, 'Upstream transcription service rejected the request')
  }
  let payload
  try { payload = await upstream.json() } catch {
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream transcription service returned invalid JSON')
  }
  const resultText = volcengine ? payload?.result?.text : payload?.text
  const text = typeof resultText === 'string' ? resultText.trim() : ''
  if (!text) throw new GatewayError('invalid_gateway_response', 502, 'Upstream transcription service returned no text')
  return { text }
}

async function normalizeEmbeddingResponse(upstream, route) {
  let payload
  try {
    payload = await upstream.json()
  } catch {
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream embedding model returned invalid JSON')
  }
  const embeddings = payload?.output?.embeddings
  if (!Array.isArray(embeddings)) {
    throw new GatewayError('invalid_gateway_response', 502, 'Upstream embedding model returned no embeddings')
  }
  const data = embeddings.map((item, fallbackIndex) => {
    const index = item?.text_index ?? fallbackIndex
    const embedding = item?.embedding
    if (!Number.isInteger(index) || !Array.isArray(embedding) || embedding.length !== route.dimension
      || embedding.some(value => typeof value !== 'number')) {
      throw new GatewayError('invalid_gateway_response', 502, 'Upstream embedding model returned an invalid vector')
    }
    return { index, embedding }
  }).sort((left, right) => left.index - right.index)
  return { object: 'list', model: route.alias, data }
}

function writeStreamFailure(response) {
  response.write(`event: error\ndata: ${JSON.stringify({
    error: { code: 'upstream_stream_failed', message: 'Upstream stream ended unexpectedly' },
  })}\n\n`)
  response.end()
}

const server = createServer(async (request, response) => {
  const startedAt = Date.now()
  const requestId = correlationId(request.headers['x-correlation-id'])
  const isSpeech = request.method === 'POST' && request.url === '/v1/audio/speech'
  const telemetry = {
    stage: 'request', failedStage: undefined, stageDurations: {}, speechChunks: 0,
    speechAttempts: isSpeech ? { generate: 0, download: 0 } : undefined,
  }
  let status = 500
  let streamRequested = false
  let terminalLogged = false
  let terminalOutcome
  let cancellationSource

  response.setHeader('X-Correlation-ID', requestId)

  const logTerminal = outcome => {
    if (terminalLogged) return
    terminalLogged = true
    console.log(JSON.stringify({
      event: 'gateway_request_finished',
      requestId,
      method: request.method,
      path: request.url,
      status,
      outcome,
      durationMs: Date.now() - startedAt,
      ...(telemetry.speechChunks ? { speechChunks: telemetry.speechChunks } : {}),
      ...(telemetry.speechAttempts ? {
        speechGenerateAttempts: telemetry.speechAttempts.generate,
        speechDownloadAttempts: telemetry.speechAttempts.download,
      } : {}),
      ...(telemetry.failedStage ? { failedStage: telemetry.failedStage } : {}),
      ...(Object.keys(telemetry.stageDurations).length ? { stageDurations: telemetry.stageDurations } : {}),
      ...(telemetry.transcriptionHttpStatus ? { transcriptionHttpStatus: telemetry.transcriptionHttpStatus } : {}),
      ...(telemetry.transcriptionBusinessCode ? { transcriptionBusinessCode: telemetry.transcriptionBusinessCode } : {}),
    }))
  }

  response.on('finish', () => logTerminal(terminalOutcome || (status < 400 ? 'success' : 'failed')))
  response.on('close', () => {
    if (!response.writableEnded) logTerminal(cancellationSource === 'timeout' ? 'timeout' : 'cancelled')
  })

  if (request.method === 'GET' && request.url === '/health') {
    status = 200
    sendJson(response, status, {
      status: 'ok',
      service: 'ai-gateway-prototype',
      chatBackend,
      models: [...modelRoutes.routes.keys()],
      embeddingModels: [...embeddingRoutes.routes.keys()],
      speechModels: [...speechRoutes.keys()],
      transcriptionModels: [...transcriptionRoutes.keys()],
    })
    return
  }

  const coachPreflight = request.url === '/v1/coach-presentation/preflight'
  const coachCheck = request.url === '/v1/coach-presentation/chat/completions'
  const isChatCompletion = request.url === '/v1/chat/completions' || coachPreflight || coachCheck
  const isEmbedding = request.url === '/v1/embeddings'
  const isTranscription = request.url === '/v1/audio/transcriptions'
  if (request.method !== 'POST' || (!isChatCompletion && !isEmbedding && !isSpeech && !isTranscription)) {
    status = 404
    sendError(response, status, 'not_found', 'Not found')
    return
  }

  const authorization = request.headers.authorization || ''
  const suppliedSecret = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : ''
  if (!secretsMatch(suppliedSecret, gatewaySecret)) {
    status = 401
    sendError(response, status, 'unauthorized', 'Unauthorized')
    return
  }

  const controller = new AbortController()
  let timeout
  let idleTimeoutMs = isSpeech ? speechTimeoutMs : upstreamTimeoutMs
  const armTimeout = () => {
    clearTimeout(timeout)
    timeout = setTimeout(() => {
      cancellationSource = 'timeout'
      controller.abort()
    }, idleTimeoutMs)
  }
  armTimeout()
  request.on('aborted', () => {
    cancellationSource = 'client_aborted'
    controller.abort()
  })
  response.on('close', () => {
    if (!response.writableEnded) {
      cancellationSource ||= 'client_closed'
      controller.abort()
    }
  })

  try {
    const body = await readJson(request)
    if (isEmbedding) {
      if (body.stream === true) {
        throw new GatewayError('invalid_request', 400, 'Embedding requests cannot stream')
      }
      const route = resolveEmbeddingRoute(body)
      const { upstream, route: resolvedRoute } = await requestEmbeddingUpstream(route, body, controller.signal)
      status = upstream.status
      sendJson(response, status, await normalizeEmbeddingResponse(upstream, resolvedRoute))
      return
    }

    if (isSpeech) {
      const route = resolveSpeechRoute(body)
      const upstream = await requestSpeechUpstream(route, body, controller.signal, telemetry)
      status = upstream.status
      response.writeHead(status, {
        'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
        'Cache-Control': 'no-store',
      })
      if (!upstream.body) { response.end(); return }
      try {
        await measured(telemetry, 'speech_response_body', async () => {
          for await (const chunk of upstream.body) {
            if (!response.write(chunk)) await waitForDrain(response, controller.signal)
          }
          controller.signal.throwIfAborted()
        })
      } catch (error) {
        if (error?.name === 'AbortError') throw new GatewayError('upstream_timeout', 504, 'Upstream speech request timed out')
        throw error
      }
      response.end()
      return
    }

    if (isTranscription) {
      const route = resolveTranscriptionRoute(body)
      status = 200
      sendJson(response, status, await requestTranscriptionUpstream(route, body, controller.signal, telemetry))
      return
    }

    streamRequested = body.stream === true
    if (streamRequested && request.headers['x-ai-stream-timing'] === 'wrong-question-guidance') {
      idleTimeoutMs = Math.max(idleTimeoutMs, 90_000)
      armTimeout()
    }
    const route = resolveRoute(body)
    const routeRevision = chatRouteRevision(route)
    if (coachPreflight || coachCheck) assertCheckRoute(route, body)
    if (coachPreflight) {
      const proof = await checkCoachCredit(route, body.remaining, controller.signal)
      status = 200
      sendJson(response, status, proof)
      return
    }
    if (coachCheck) assertCheckChat(body, request.headers, routeRevision)
    const expectedRevision = request.headers['x-ai-expected-route-revision']
    if (chatBackend !== 'direct' && (hasToolContext(body) || expectedRevision !== undefined)) {
      throw new GatewayError('agent_route_unavailable', 503, 'Agent requires a verified direct route; proxy routing is not enabled for Agent requests')
    }
    if (expectedRevision !== undefined && expectedRevision !== routeRevision) {
      throw new GatewayError('route_revision_mismatch', 409, 'Model route changed; verify capabilities again')
    }
    const { response: upstream, fallback } = await requestUpstream(route, body, controller.signal, expectedRevision !== undefined, coachCheck)

    status = upstream.status
    response.writeHead(status, {
      'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
      'X-AI-Route-Revision': routeRevision,
      'X-AI-Route-Result': chatBackend !== 'direct' ? 'unknown' : fallback ? 'fallback' : 'primary',
    })

    if (!upstream.body) {
      response.end()
      return
    }

    const isEventStream = streamRequested && (upstream.headers.get('content-type') || '').includes('text/event-stream')
    const streamDecoder = isEventStream ? new TextDecoder() : null
    let streamBuffer = ''
    try {
      for await (const chunk of upstream.body) {
        if (streamDecoder) {
          streamBuffer += streamDecoder.decode(chunk, { stream: true })
          let end
          while ((end = streamBuffer.indexOf('\n')) !== -1) {
            const line = streamBuffer.slice(0, end).trimEnd()
            streamBuffer = streamBuffer.slice(end + 1)
            if (!line.startsWith('data:')) continue
            try {
              const frame = JSON.parse(line.slice(5).trim())
              const progress = frame?.choices?.some?.(choice => {
                const delta = choice?.delta
                return (typeof delta?.content === 'string' && delta.content.length > 0)
                  || delta?.tool_calls?.some?.(call => call?.id || call?.function?.name || call?.function?.arguments)
              })
              if (progress) armTimeout()
            } catch { /* Heartbeats, completion markers and invalid frames are not progress. */ }
          }
          if (streamBuffer.length > 1_000_000) streamBuffer = ''
        }
        if (!response.write(chunk)) {
          await new Promise(resolve => response.once('drain', resolve))
        }
      }
      response.end()
    } catch {
      status = 502
      if (streamRequested) writeStreamFailure(response)
      else response.destroy()
    }
  } catch (error) {
    const gatewayError = error instanceof GatewayError
      ? error
      : new GatewayError('gateway_request_failed', 502, 'Gateway request failed')
    status = gatewayError.status
    terminalOutcome = gatewayError.code === 'upstream_timeout' ? 'timeout' : 'failed'
    if (!response.headersSent) {
      sendError(response, status, gatewayError.code, gatewayError.message, gatewayError.retryAfterSeconds)
    } else if (streamRequested) {
      writeStreamFailure(response)
    } else {
      response.destroy()
    }
  } finally {
    clearTimeout(timeout)
  }
})

server.listen(port, host, () => {
  console.log(JSON.stringify({
    event: 'ready',
    service: 'ai-gateway-prototype',
    host,
    port,
    models: [...modelRoutes.routes.keys()],
  }))
})
