import { ServiceUnavailableException } from '@nestjs/common'
import { isAbsolute } from 'node:path'
import { MAX_SOURCE_IMAGE_BYTES } from './wrong-question-source-image'

export const generationUnavailable = '生图服务暂时不可用，请稍后再试'

export function coachImageDirectory() {
  const path = process.env.COACH_IMAGE_STORAGE_DIR?.trim()
  return path && isAbsolute(path) ? path : undefined
}

function configuration() {
  const base = process.env.COACH_IMAGE_GATEWAY_URL
  const secret = process.env.COACH_IMAGE_GATEWAY_SECRET
  if (!base || !secret) return
  try {
    const endpoint = new URL(base)
    const local = endpoint.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(endpoint.hostname)
    if (!local || endpoint.username || endpoint.password
      || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) return
    endpoint.pathname = '/v1/images/generations'
    return { base, secret, endpoint }
  } catch { return }
}

export function transportReady(): boolean {
  return !!configuration()
}

export function coachImageTransport() {
  const config = configuration()
  const directory = coachImageDirectory()
  if (!config || !directory) return
  const { base, secret, endpoint } = config
  const current = () => process.env.COACH_IMAGE_GATEWAY_URL === base &&
    process.env.COACH_IMAGE_GATEWAY_SECRET === secret && coachImageDirectory() === directory
  return {
    origin: endpoint.origin,
    directory,
    current,
    async generate(prompt: string) {
      if (!current()) throw new ServiceUnavailableException(generationUnavailable)
      return fetchImage(endpoint, secret, prompt)
    },
  }
}

async function fetchImage(endpoint: URL, secret: string, prompt: string) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 115_000)
  try {
    const request = new Request(endpoint, {
      method: 'POST', redirect: 'error', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body: JSON.stringify({ prompt }),
    })
    const result = await fetch(request)
    if (result.status === 503) throw new ServiceUnavailableException('生图模型未配置或未获授权，请联系管理员')
    if (!result.ok || result.headers.get('content-type') !== 'image/png' || !result.body) throw new Error('Invalid gateway response')
    const chunks: Uint8Array[] = []
    let length = 0
    const reader = result.body.getReader()
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        length += value.length
        if (length > MAX_SOURCE_IMAGE_BYTES) throw new Error('Image exceeds size limit')
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }
    const bytes = Buffer.concat(chunks, length)
    if (length < 24 || bytes.readUInt32BE(16) !== 1024 || bytes.readUInt32BE(20) !== 1024) throw Error('Invalid generated image dimensions')
    return bytes
  } catch (error) {
    if (error instanceof ServiceUnavailableException) throw error
    throw new ServiceUnavailableException(generationUnavailable)
  } finally {
    controller.abort()
    clearTimeout(timeout)
  }
}
