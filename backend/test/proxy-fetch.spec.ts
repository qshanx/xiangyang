import { createServer } from 'node:http'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { proxyFetch } from '../src/common/proxy-fetch'

test('proxyFetch bypasses configured proxies for loopback services', async () => {
  const previousProxy = process.env.HTTPS_PROXY
  process.env.HTTPS_PROXY = 'http://127.0.0.1:1'
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ ok: true }))
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const response = await proxyFetch(`http://127.0.0.1:${address.port}/health`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    if (previousProxy === undefined) delete process.env.HTTPS_PROXY
    else process.env.HTTPS_PROXY = previousProxy
  }
})

test('proxyFetch bypasses a configured foreign proxy for the official domestic DeepSeek endpoint', async () => {
  const previousProxy = process.env.HTTPS_PROXY
  const originalFetch = globalThis.fetch
  process.env.HTTPS_PROXY = 'http://127.0.0.1:1'
  globalThis.fetch = async (input: RequestInfo | URL) => {
    assert.equal(new URL(String(input)).hostname, 'api.deepseek.com')
    return new Response(JSON.stringify({ ok: true }), { status: 200 })
  }

  try {
    const response = await proxyFetch('https://api.deepseek.com/v1/chat/completions')
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
  } finally {
    globalThis.fetch = originalFetch
    if (previousProxy === undefined) delete process.env.HTTPS_PROXY
    else process.env.HTTPS_PROXY = previousProxy
  }
})

test('proxyFetch can expose response chunks before a streaming response ends', async () => {
  let responseEnded = false
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    response.write('data: first\n\n')
    setTimeout(() => {
      responseEnded = true
      response.end('data: second\n\n')
    }, 30)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const response = await proxyFetch(`http://127.0.0.1:${address.port}/stream`, {
      streamResponse: true,
    })
    const reader = response.body?.getReader()
    assert.ok(reader)
    const first = await reader.read()
    assert.equal(new TextDecoder().decode(first.value), 'data: first\n\n')
    assert.equal(responseEnded, false)
    await reader.cancel()
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
})

test('proxyFetch keeps the timeout active while reading a non-streaming body', async () => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.write('{"answer":')
    // Deliberately leave the response body unfinished after headers are sent.
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    await assert.rejects(
      proxyFetch(`http://127.0.0.1:${address.port}/stalled`, { timeout: 30 }),
      error => error instanceof Error && error.name === 'AbortError',
    )
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  }
})
