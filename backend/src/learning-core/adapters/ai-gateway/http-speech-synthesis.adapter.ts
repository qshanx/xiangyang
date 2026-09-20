import { Logger } from '@nestjs/common'
import { proxyFetch, type ProxyFetchOptions } from '../../../common/proxy-fetch'
import {
  SpeechSynthesisError,
  type SpeechSynthesisPort,
  type SpeechSynthesisRequest,
  type SpeechSynthesisResult,
} from '../../ports/speech-synthesis.port'

type GatewayFetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>

export class HttpSpeechSynthesisAdapter implements SpeechSynthesisPort {
  private readonly logger = new Logger(HttpSpeechSynthesisAdapter.name)

  constructor(
    private readonly config: { baseUrl?: string; accessSecret?: string; modelAlias?: string; timeoutMs?: number },
    private readonly fetcher: GatewayFetcher = proxyFetch,
  ) {}

  async synthesize(request: SpeechSynthesisRequest): Promise<SpeechSynthesisResult> {
    const startedAt = Date.now()
    const requestId = safeRequestId(request.requestId)
    const baseUrl = String(this.config.baseUrl || '').trim().replace(/\/+$/, '')
    const accessSecret = String(this.config.accessSecret || '').trim()
    const modelAlias = String(this.config.modelAlias || '').trim()
    if (!baseUrl || !accessSecret || !modelAlias) {
      throw new SpeechSynthesisError('speech_not_configured', '英文朗读服务尚未配置')
    }

    let response: Response
    try {
      response = await this.fetcher(baseUrl + '/v1/audio/speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + accessSecret,
          ...(requestId ? { 'X-Correlation-ID': requestId } : {}),
        },
        body: JSON.stringify({
          model: modelAlias,
          input: request.text,
          locale: request.locale,
          response_format: 'mp3',
        }),
        timeout: this.config.timeoutMs || 45_000,
      })
    } catch (error) {
      if (isAbortError(error)) {
        this.logTerminal(requestId, startedAt, 'upstream_timeout')
        throw new SpeechSynthesisError('upstream_timeout', '英文朗读生成超时，请重试')
      }
      this.logTerminal(requestId, startedAt, 'upstream_unavailable')
      throw new SpeechSynthesisError('upstream_unavailable', '英文朗读暂时不可用，请稍后重试')
    }
    if (!response.ok) {
      const gatewayCode = await readGatewayErrorCode(response)
      const failure = mapGatewayFailure(response.status, gatewayCode, response.headers.get('retry-after'))
      this.logTerminal(requestId, startedAt, failure.code, response.status)
      throw new SpeechSynthesisError(failure.code, failure.message, failure.retryAfterSeconds)
    }
    const contentType = response.headers.get('content-type') || ''
    let audio: Uint8Array
    try {
      audio = new Uint8Array(await response.arrayBuffer())
    } catch (error) {
      if (isAbortError(error)) {
        this.logTerminal(requestId, startedAt, 'upstream_timeout', response.status)
        throw new SpeechSynthesisError('upstream_timeout', '英文朗读生成超时，请重试')
      }
      this.logTerminal(requestId, startedAt, 'invalid_gateway_response', response.status)
      throw new SpeechSynthesisError('invalid_gateway_response', '英文朗读服务返回异常')
    }
    if (!contentType.startsWith('audio/') || audio.byteLength === 0) {
      this.logTerminal(requestId, startedAt, 'invalid_gateway_response', response.status)
      throw new SpeechSynthesisError('invalid_gateway_response', '英文朗读服务返回异常')
    }
    this.logTerminal(requestId, startedAt, 'success', response.status)
    return { audio, contentType }
  }

  private logTerminal(requestId: string | undefined, startedAt: number, outcome: string, status?: number) {
    this.logger.log(JSON.stringify({
      event: 'speech_gateway_request_finished',
      ...(requestId ? { requestId } : {}),
      outcome,
      ...(status === undefined ? {} : { status }),
      durationMs: Date.now() - startedAt,
    }))
  }
}

function safeRequestId(value: unknown) {
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : undefined
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === 'AbortError'
}

async function readGatewayErrorCode(response: Response) {
  try {
    const payload = await response.json() as { error?: { code?: unknown } }
    return typeof payload?.error?.code === 'string' ? payload.error.code : undefined
  } catch {
    return undefined
  }
}

function mapGatewayFailure(status: number, gatewayCode: string | undefined, retryAfterHeader: string | null) {
  if (status === 504 || gatewayCode === 'upstream_timeout') {
    return { code: 'upstream_timeout' as const, message: '英文朗读生成超时，请重试', retryAfterSeconds: undefined }
  }
  if (status === 429 || gatewayCode === 'upstream_rate_limited') {
    return {
      code: 'upstream_rate_limited' as const,
      message: '朗读请求较多，请稍后重试',
      retryAfterSeconds: readRetryAfterSeconds(retryAfterHeader),
    }
  }
  if (status === 401 || status === 403 || gatewayCode === 'unauthorized') {
    return { code: 'speech_not_configured' as const, message: '英文朗读服务正在维护，请稍后再试', retryAfterSeconds: undefined }
  }
  if (status >= 500) {
    return { code: 'upstream_unavailable' as const, message: '英文朗读暂时不可用，请稍后重试', retryAfterSeconds: undefined }
  }
  return { code: 'upstream_rejected' as const, message: '英文朗读暂时不可用，请稍后重试', retryAfterSeconds: undefined }
}

function readRetryAfterSeconds(value: string | null) {
  const seconds = Number(value)
  return Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600 ? seconds : undefined
}
