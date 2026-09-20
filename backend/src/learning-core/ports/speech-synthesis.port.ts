export type SpeechSynthesisRequest = {
  text: string
  locale: 'en-GB'
  requestId?: string
  signal?: AbortSignal
}

export type SpeechSynthesisResult = {
  audio: Uint8Array
  contentType: string
}

export class SpeechSynthesisError extends Error {
  constructor(
    readonly code: 'speech_not_configured' | 'upstream_timeout' | 'upstream_rate_limited' | 'upstream_unavailable' | 'upstream_rejected' | 'unsupported_audio_format' | 'invalid_gateway_response',
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = 'SpeechSynthesisError'
  }
}

export interface SpeechSynthesisPort {
  synthesize(request: SpeechSynthesisRequest): Promise<SpeechSynthesisResult>
}

export const SPEECH_SYNTHESIS_PORT = Symbol('SPEECH_SYNTHESIS_PORT')
