import { createHash, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'

const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 3107)
const gatewaySecret = process.env.GATEWAY_SECRET || ''
const providerKey = process.env.DEEPSEEK_API_KEY || ''
const upstreamUrl =
  process.env.DEEPSEEK_BASE_URL ||
  'https://api.deepseek.com/v1/chat/completions'
const upstreamModel = process.env.DEEPSEEK_MODEL || 'deepseek-chat'
const maxBodyBytes = 2 * 1024 * 1024

if (!gatewaySecret || !providerKey) {
  throw new Error('GATEWAY_SECRET and DEEPSEEK_API_KEY are required')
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

async function readJson(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > maxBodyBytes) {
      const error = new Error('Request body too large')
      error.statusCode = 413
      throw error
    }
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

const server = createServer(async (request, response) => {
  const startedAt = Date.now()
  let status = 500

  response.on('finish', () => {
    console.log(
      JSON.stringify({
        method: request.method,
        path: request.url,
        status,
        durationMs: Date.now() - startedAt,
      }),
    )
  })

  if (request.method === 'GET' && request.url === '/health') {
    status = 200
    sendJson(response, status, { status: 'ok', service: 'ai-gateway-prototype' })
    return
  }

  if (
    request.method !== 'POST' ||
    request.url !== '/v1/chat/completions'
  ) {
    status = 404
    sendJson(response, status, { error: 'Not found' })
    return
  }

  const authorization = request.headers.authorization || ''
  const suppliedSecret = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : ''
  if (!secretsMatch(suppliedSecret, gatewaySecret)) {
    status = 401
    sendJson(response, status, { error: 'Unauthorized' })
    return
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 65_000)
  request.on('aborted', () => controller.abort())
  response.on('close', () => {
    if (!response.writableEnded) controller.abort()
  })

  try {
    const body = await readJson(request)
    body.model = upstreamModel

    const upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${providerKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    status = upstream.status
    response.writeHead(status, {
      'Content-Type':
        upstream.headers.get('content-type') || 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    })

    if (!upstream.body) {
      response.end()
      return
    }

    for await (const chunk of upstream.body) {
      if (!response.write(chunk)) {
        await new Promise((resolve) => response.once('drain', resolve))
      }
    }
    response.end()
  } catch (error) {
    if (!response.headersSent) {
      status = error.statusCode || (error.name === 'AbortError' ? 504 : 502)
      sendJson(response, status, {
        error: status === 504 ? 'Upstream timeout' : 'Gateway request failed',
      })
    } else {
      response.end()
    }
  } finally {
    clearTimeout(timeout)
  }
})

server.listen(port, host, () => {
  console.log(
    JSON.stringify({
      event: 'ready',
      service: 'ai-gateway-prototype',
      host,
      port,
    }),
  )
})
