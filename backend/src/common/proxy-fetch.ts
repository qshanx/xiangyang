/**
 * Proxy-aware fetch utility
 *
 * 如果设置了 HTTP_PROXY / HTTPS_PROXY / ALL_PROXY 环境变量，
 * 使用 https-proxy-agent 通过代理发送请求。
 * 否则使用 Node.js 原生 fetch。
 *
 * 同时兼容 OpenAI、DeepSeek、Claude、Gemini 等外部 API 调用。
 */
import * as https from 'https'
import * as http from 'http'
// https-proxy-agent 是 ESM-only 包，用 require 避免 moduleResolution 问题
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { HttpsProxyAgent } = require('https-proxy-agent') as any

function upstreamHeaders(headers: http.IncomingHttpHeaders) {
  const result = new Headers()
  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue
    result.set(name, Array.isArray(value) ? value.join(', ') : value)
  }
  return result
}

/** 获取代理 URL，优先 HTTPS_PROXY */
function getProxyUrl(): string | undefined {
  // Also try to load from .env file if process.env is empty
  // This ensures proxy works even when started without --env-file
  try {
    const fs = require('fs')
    const path = require('path')
    const envPath = path.join(__dirname, '..', '..', '.env')
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, 'utf-8')
      const match = envContent.match(/^HTTPS_PROXY=(.+)$/m)
      if (match && !process.env.HTTPS_PROXY) {
        process.env.HTTPS_PROXY = match[1].trim()
        console.log(`[proxyFetch] Loaded HTTPS_PROXY from .env: ${process.env.HTTPS_PROXY}`)
      }
    }
  } catch {}
  return process.env.HTTPS_PROXY
    || process.env.https_proxy
    || process.env.HTTP_PROXY
    || process.env.http_proxy
    || process.env.ALL_PROXY
    || process.env.all_proxy
    || undefined
}

/**
 * 代理感知的 fetch 函数
 * 兼容原生 fetch 的全部参数，额外支持 proxyAgent 选项
 */
export interface ProxyFetchOptions extends RequestInit {
  proxyUrl?: string
  /** 强制直连，用于已确认可从国内访问的 Provider/中转。 */
  bypassProxy?: boolean
  /** 超时毫秒（默认 15000；流式响应可传 null 关闭总期限） */
  timeout?: number | null
  /** 保留响应体流，不在代理层预先缓冲完整内容。 */
  streamResponse?: boolean
  /** 流式调用方自行管控正文空闲时间时，HTTP 时限仅覆盖收到响应头之前。 */
  timeoutUntilHeaders?: boolean
}

export async function proxyFetch(
  url: string,
  options?: ProxyFetchOptions,
): Promise<Response> {
  const hostname = new URL(url).hostname.replace(/^\[|\]$/g, '')
  const isLoopback = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
  // DeepSeek is configured as a domestic direct provider. Sending its official
  // endpoint through the foreign HTTPS proxy adds an avoidable hop and can
  // buffer the first SSE chunk.
  const isOfficialDeepSeek = hostname === 'api.deepseek.com'
  const proxyUrl = isLoopback || isOfficialDeepSeek || options?.bypassProxy
    ? undefined
    : (options?.proxyUrl || getProxyUrl())
  const timeout = options?.timeout === null ? undefined : options?.timeout ?? 15000

  if (!proxyUrl) {
    const controller = new AbortController()
    const abort = () => controller.abort()
    const timer = timeout === undefined ? undefined : setTimeout(abort, timeout)
    const externalSignal = options?.signal
    if (externalSignal?.aborted) abort()
    else externalSignal?.addEventListener('abort', abort, { once: true })
    const cleanup = () => { if (timer) clearTimeout(timer); externalSignal?.removeEventListener('abort', abort) }
    const { proxyUrl: _proxyUrl, bypassProxy: _bypassProxy, timeout: _timeout, streamResponse: _streamResponse, timeoutUntilHeaders, ...fetchOptions } = options || {}
    let ownsStream = false
    try {
      const response = await fetch(url, { ...fetchOptions, signal: controller.signal } as RequestInit)
      if (options?.streamResponse && response.body) {
        if (timeoutUntilHeaders && response.ok && timer) clearTimeout(timer)
        const reader = response.body.getReader()
        const body = new ReadableStream<Uint8Array>({
          async pull(sink) {
            try {
              const next = await reader.read()
              if (next.done) { cleanup(); reader.releaseLock(); sink.close() }
              else sink.enqueue(next.value)
            } catch (error) { cleanup(); sink.error(error) }
          },
          async cancel() {
            cleanup(); controller.abort()
            await reader.cancel().catch(() => {})
          },
        })
        ownsStream = true
        return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers })
      }
      if (options?.streamResponse) return response
      const body = await response.arrayBuffer()
      return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers })
    } finally { if (!ownsStream) cleanup() }
  }

  // 有代理：使用 https.request + HttpsProxyAgent
  const agent = new HttpsProxyAgent(proxyUrl)
  const parsedUrl = new URL(url)
  const isHttps = parsedUrl.protocol === 'https:'
  const mod = isHttps ? https : http

  return new Promise((resolve, reject) => {
    const requestOptions: https.RequestOptions = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname + parsedUrl.search,
      method: options?.method || 'GET',
      signal: options?.signal || undefined,
      agent,
      headers: { ...(options?.headers as Record<string, string>) },
      timeout,
    }

    const req = mod.request(requestOptions, (res) => {
      if (options?.streamResponse) {
        if (options.timeoutUntilHeaders && res.statusCode && res.statusCode >= 200 && res.statusCode < 300) req.setTimeout(0)
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            res.on('data', (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)))
            res.on('end', () => controller.close())
            res.on('error', error => controller.error(error))
          },
          cancel() {
            res.destroy()
          },
        })
        resolve(new Response(body, {
          status: res.statusCode || 500,
          statusText: res.statusMessage || '',
          headers: upstreamHeaders(res.headers),
        }))
        return
      }
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('end', () => {
        resolve(new Response(Buffer.concat(chunks), {
          status: res.statusCode || 500,
          statusText: res.statusMessage || '',
          headers: upstreamHeaders(res.headers),
        }))
      })
    })

    req.on('error', (err: Error) => reject(err))
    req.on('timeout', () => { req.destroy(); reject(Object.assign(new Error('连接超时'), { name: 'AbortError' })) })

    if (options?.body) req.write(options.body as string)
    req.end()
  })
}
