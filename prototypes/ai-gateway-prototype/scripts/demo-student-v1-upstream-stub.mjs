import { createServer } from 'node:http'

// DEMO ONLY: a stateless, local OpenAI-compatible upstream. It never reads
// provider credentials and does not retain request or business data.
const host = process.env.DEMO_UPSTREAM_HOST || '127.0.0.1'
const port = Number(process.env.DEMO_UPSTREAM_PORT || 3108)
const token = process.env.DEMO_UPSTREAM_TOKEN || 'demo-student-v1-upstream-token'

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}

async function readJson(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return null }
}

const server = createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/v1/chat/completions') {
    sendJson(response, 404, { error: { code: 'not_found', message: 'Demo upstream route not found' } })
    return
  }
  if (request.headers.authorization !== `Bearer ${token}`) {
    sendJson(response, 401, { error: { code: 'unauthorized', message: 'Demo upstream token is invalid' } })
    return
  }
  const body = await readJson(request)
  if (!body || typeof body.model !== 'string' || !Array.isArray(body.messages)) {
    sendJson(response, 400, { error: { code: 'invalid_request', message: 'Demo upstream received an invalid chat request' } })
    return
  }

  const answer = '当然可以。先把题目中的已知条件列出来，再一步一步推导；把具体题目发给我，我陪你一起做。'
  if (!body.stream) {
    sendJson(response, 200, { choices: [{ message: { content: answer } }] })
    return
  }

  response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' })
  response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '当然可以。先把题目中的已知条件列出来，' } }] })}\n\n`)
  response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '再一步一步推导；把具体题目发给我，我陪你一起做。' } }] })}\n\n`)
  response.end('data: [DONE]\n\n')
})

server.listen(port, host, () => {
  process.stdout.write(`DEMO student V1 upstream stub listening on http://${host}:${port}\n`)
})
