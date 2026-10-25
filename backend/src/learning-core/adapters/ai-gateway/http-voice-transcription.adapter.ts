import { proxyFetch, type ProxyFetchOptions } from '../../../common/proxy-fetch'
import {
  VoiceTranscriptionError,
  type VoiceTranscriptionPort,
  type VoiceTranscriptionRequest,
  type VoiceTranscriptionResult,
} from '../../ports/voice-transcription.port'

type GatewayFetcher = (url: string, options?: ProxyFetchOptions) => Promise<Response>

export class HttpVoiceTranscriptionAdapter implements VoiceTranscriptionPort {
  constructor(
    private readonly config: { baseUrl?: string; accessSecret?: string; timeoutMs?: number },
    private readonly fetcher: GatewayFetcher = proxyFetch,
  ) {}

  async transcribe(request: VoiceTranscriptionRequest): Promise<VoiceTranscriptionResult> {
    const baseUrl = String(this.config.baseUrl || '').trim().replace(/\/+$/, '')
    const accessSecret = String(this.config.accessSecret || '').trim()
    if (!baseUrl || !accessSecret || !request.modelAlias) {
      throw new VoiceTranscriptionError('voice_not_configured', '语音输入服务尚未配置')
    }

    let response: Response
    try {
      response = await this.fetcher(baseUrl + '/v1/audio/transcriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessSecret },
        body: JSON.stringify({
          model: request.modelAlias,
          audio_base64: Buffer.from(request.audio).toString('base64'),
          file_name: request.fileName,
          content_type: request.contentType,
          language: request.language,
        }),
        timeout: request.timeoutMs || this.config.timeoutMs || 45_000,
        signal: request.signal,
      })
    } catch {
      throw new VoiceTranscriptionError('upstream_unavailable', '语音识别暂时不可用，请稍后重试')
    }
    if (!response.ok) {
      if (response.status === 422) {
        let body: any
        try { body = await response.json() } catch {}
        if (body?.error?.code === 'no_speech') {
          throw new VoiceTranscriptionError('no_speech', '没有识别到人声，请检查麦克风，按住说话后再松开重试。')
        }
      }
      throw new VoiceTranscriptionError(response.status >= 500 ? 'upstream_unavailable' : 'upstream_rejected', '语音识别暂时不可用，请稍后重试')
    }
    let body: any
    try { body = await response.json() } catch {
      throw new VoiceTranscriptionError('invalid_gateway_response', '语音识别服务返回异常')
    }
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    if (!text) throw new VoiceTranscriptionError('invalid_gateway_response', '没有识别到可用文字，请重试')
    return { text }
  }

  async isModelAvailable(modelAlias: string, signal?: AbortSignal) {
    const baseUrl = String(this.config.baseUrl || '').trim().replace(/\/+$/, '')
    const accessSecret = String(this.config.accessSecret || '').trim()
    if (!baseUrl || !accessSecret || !modelAlias) return false
    try {
      const response = await this.fetcher(baseUrl + '/health', {
        headers: { Authorization: 'Bearer ' + accessSecret },
        timeout: 5_000,
        signal,
      })
      if (!response.ok) return false
      const body: any = await response.json()
      return Array.isArray(body?.transcriptionModels) && body.transcriptionModels.includes(modelAlias)
    } catch {
      return false
    }
  }
}
