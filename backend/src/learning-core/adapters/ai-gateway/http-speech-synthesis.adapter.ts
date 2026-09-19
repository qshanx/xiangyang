import { proxyFetch, type ProxyFetchOptions } from '../../../common/proxy-fetch'
import {
  SpeechSynthesisError,
  type SpeechSynthesisPort,
  type SpeechSynthesisRequest,
  type SpeechSynthesisResult,
} from '../../ports/speech-synthesis.port'

type GatewayFetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>

export class HttpSpeechSynthesisAdapter implements SpeechSynthesisPort {
  constructor(
    private readonly config: { baseUrl?: string; accessSecret?: string; modelAlias?: string; timeoutMs?: number },
    private readonly fetcher: GatewayFetcher = proxyFetch,
  ) {}

  async synthesize(request: SpeechSynthesisRequest): Promise<SpeechSynthesisResult> {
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
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessSecret },
        body: JSON.stringify({
          model: modelAlias,
          input: request.text,
          locale: request.locale,
          response_format: 'mp3',
        }),
        timeout: this.config.timeoutMs || 45_000,
      })
    } catch {
      throw new SpeechSynthesisError('upstream_unavailable', '英文朗读暂时不可用，请稍后重试')
    }
    if (!response.ok) {
      throw new SpeechSynthesisError(response.status >= 500 ? 'upstream_unavailable' : 'upstream_rejected', '英文朗读暂时不可用，请稍后重试')
    }
    const contentType = response.headers.get('content-type') || ''
    const audio = new Uint8Array(await response.arrayBuffer())
    if (!contentType.startsWith('audio/') || audio.byteLength === 0) {
      throw new SpeechSynthesisError('invalid_gateway_response', '英文朗读服务返回异常')
    }
    return { audio, contentType }
  }
}
