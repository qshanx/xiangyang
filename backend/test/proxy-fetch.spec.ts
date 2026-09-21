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
  let releaseSecondChunk!: () => void
  const secondChunk = new Promise<void>(resolve => { releaseSecondChunk = resolve })
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    response.write('data: first\n\n')
    void secondChunk.then(() => {
      responseEnded = true
      response.end('data: second\n\n')
    })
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
    releaseSecondChunk()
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

test('proxyFetch preserves binary response headers through an HTTP proxy', async () => {
  const proxy = createServer()
  proxy.on('connect', (_request, socket) => {
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    socket.once('data', () => {
      socket.end('HTTP/1.1 200 OK\r\nContent-Type: audio/mpeg\r\nX-Upstream-Trace: audio-proxy\r\nContent-Length: 3\r\n\r\n\x01\x02\x03')
    })
  })
  await new Promise<void>(resolve => proxy.listen(0, '127.0.0.1', resolve))
  try {
    const address = proxy.address()
    assert.ok(address && typeof address !== 'string')
    const response = await proxyFetch('http://speech-provider.invalid/v1/audio/speech', {
      proxyUrl: `http://127.0.0.1:${address.port}`,
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'audio/mpeg')
    assert.equal(response.headers.get('x-upstream-trace'), 'audio-proxy')
    assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [1, 2, 3])
  } finally {
    await new Promise<void>((resolve, reject) => proxy.close(error => error ? reject(error) : resolve()))
  }
})

test('task cancellation closes a proxy response even while bytes keep arriving', { timeout: 5000 }, async () => {
  const proxy = createServer()
  let connectedSocket: any
  let chunks = 0
  let ready!: () => void
  const flowing = new Promise<void>(resolve => { ready = resolve })
  proxy.on('connect', (_request, socket) => {
    connectedSocket = socket
    socket.on('error', () => {})
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    socket.once('data', () => {
      socket.write('HTTP/1.1 200 OK\r\nContent-Type: audio/mpeg\r\nTransfer-Encoding: chunked\r\n\r\n')
      const interval = setInterval(() => {
        socket.write('1\r\nx\r\n')
        if (++chunks === 3) ready()
      }, 10)
      socket.once('close', () => clearInterval(interval))
    })
  })
  await new Promise<void>(resolve => proxy.listen(0, '127.0.0.1', resolve))
  try {
    const address = proxy.address()
    assert.ok(address && typeof address !== 'string')
    const controller = new AbortController()
    const pending = proxyFetch('http://speech-provider.invalid/v1/audio/speech', {
      proxyUrl: `http://127.0.0.1:${address.port}`, timeout: 1000, signal: controller.signal,
    })
    const rejected = assert.rejects(pending, (error: any) => error.name === 'AbortError')
    await flowing
    const closed = new Promise<void>(resolve => connectedSocket.once('close', () => resolve()))
    controller.abort()
    await rejected
    await closed
    assert.ok(chunks >= 3)
  } finally {
    connectedSocket?.destroy()
    await new Promise<void>(resolve => proxy.close(() => resolve()))
  }
})

test('stream timeout survives headers and external cancellation reaches upstream', async () => {
 const server=createServer((_req,res)=>{res.writeHead(200);res.write('first')})
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
 try {
  const a=server.address();assert.ok(a&&typeof a!=='string')
  for(const external of [false,true]) {
   const controller=new AbortController()
   const response=await proxyFetch(`http://127.0.0.1:${a.port}`,{streamResponse:true,timeout:external?5000:80,signal:controller.signal})
   const reader=response.body!.getReader();await reader.read();if(external)controller.abort()
   const result=await Promise.race([reader.read().then(()=> 'finished',e=>e.name),new Promise(resolve=>setTimeout(()=>resolve('still_waiting'),200))])
   await reader.cancel().catch(()=>{});assert.equal(result,'AbortError')
  }
 } finally {server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()))}
})
