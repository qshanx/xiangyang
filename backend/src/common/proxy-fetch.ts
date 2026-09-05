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
  /** 超时毫秒（默认 15000） */
  timeout?: number
  /** 保留响应体流，不在代理层预先缓冲完整内容。 */
  streamResponse?: boolean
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
  const timeout = options?.timeout ?? 15000

  if (!proxyUrl) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeout)
    const { proxyUrl: _proxyUrl, bypassProxy: _bypassProxy, timeout: _timeout, streamResponse: _streamResponse, ...fetchOptions } = options || {}
    try {
      const response = await fetch(url, { ...fetchOptions, signal: controller.signal } as RequestInit)
      if (options?.streamResponse) return response

      // Keep the timeout active until the non-streaming body is fully read.  Some
      // providers send headers promptly and then stall while producing JSON; clearing
      // the timer after headers leaves callers waiting forever on response.json().
      const body = await response.arrayBuffer()
      return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      })
    } finally {
      clearTimeout(timer)
    }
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
      agent,
      headers: { ...(options?.headers as Record<string, string>) },
      timeout,
    }

    const req = mod.request(requestOptions, (res) => {
      if (options?.streamResponse) {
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
        }))
        return
      }
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('end', () => {
        resolve(new Response(Buffer.concat(chunks), {
          status: res.statusCode || 500,
          statusText: res.statusMessage || '',
        }))
      })
    })

    req.on('error', (err: Error) => reject(err))
    req.on('timeout', () => { req.destroy(); reject(Object.assign(new Error('连接超时'), { name: 'AbortError' })) })

    if (options?.body) req.write(options.body as string)
    req.end()
  })
}
