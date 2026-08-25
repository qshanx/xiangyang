import { proxyFetch, type ProxyFetchOptions } from '../../../common/proxy-fetch'
import {
  EmbeddingError,
  type EmbeddingErrorCode,
  type EmbeddingPort,
  type EmbeddingRequest,
} from '../../ports/embedding.port'

type GatewayFetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>

export type HttpEmbeddingConfig = {
  baseUrl?: string
  accessSecret?: string
  timeoutMs?: number
}

const gatewayErrorCodes = new Set<EmbeddingErrorCode>([
  'unauthorized',
  'model_not_available',
  'upstream_timeout',
  'upstream_rejected',
  'upstream_unavailable',
  'gateway_request_failed',
])

export class HttpEmbeddingAdapter implements EmbeddingPort {
  constructor(
    private readonly config: HttpEmbeddingConfig,
    private readonly fetcher: GatewayFetcher = proxyFetch,
  ) {}

  async embed(request: EmbeddingRequest): Promise<number[][]> {
    const response = await this.requestGateway(request)
    const data = this.parseJson(await response.text())
    if (!response.ok) this.throwGatewayError(data, response.status)

    const rows = data?.data
    if (!Array.isArray(rows) || rows.length !== request.texts.length) {
      throw new EmbeddingError('invalid_gateway_response', 'AI Gateway returned an incomplete embedding response')
    }
    const vectors = rows
      .map((row: any, fallbackIndex: number) => ({ index: row?.index ?? fallbackIndex, vector: row?.embedding }))
      .sort((left: any, right: any) => left.index - right.index)
      .map((row: any) => row.vector)
    for (const vector of vectors) {
      if (!Array.isArray(vector) || vector.length !== request.dimension || vector.some(value => typeof value !== 'number')) {
        throw new EmbeddingError('invalid_gateway_response', 'AI Gateway returned an embedding with an invalid dimension')
      }
    }
    return vectors
  }

  private async requestGateway(request: EmbeddingRequest): Promise<Response> {
    const baseUrl = String(this.config.baseUrl || '').trim().replace(/\/+$/, '')
    const accessSecret = String(this.config.accessSecret || '').trim()
    if (!baseUrl || !accessSecret) {
      throw new EmbeddingError('gateway_not_configured', 'AI Gateway URL or access secret is not configured')
    }

    try {
      return await this.fetcher(`${baseUrl}/v1/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessSecret}`,
        },
        body: JSON.stringify({
          model: request.modelAlias,
          input: request.texts,
          dimension: request.dimension,
          text_type: request.textType,
        }),
        timeout: this.config.timeoutMs || 45000,
      })
    } catch (error: any) {
      if (error instanceof EmbeddingError) throw error
      if (error?.name === 'AbortError' || /超时|timed?\s*out/i.test(String(error?.message || ''))) {
        throw new EmbeddingError('upstream_timeout', 'AI Gateway embedding request timed out')
      }
      throw new EmbeddingError('gateway_request_failed', 'AI Gateway embedding request failed')
    }
  }

  private parseJson(value: string): any {
    try {
      return value ? JSON.parse(value) : null
    } catch {
      return null
    }
  }

  private throwGatewayError(data: any, status: number): never {
    const candidateCode = data?.error?.code as EmbeddingErrorCode | undefined
    const code = candidateCode && gatewayErrorCodes.has(candidateCode)
      ? candidateCode
      : 'gateway_request_failed'
    throw new EmbeddingError(
      code,
      data?.error?.message || 'AI Gateway embedding request failed',
      status,
    )
  }
}
