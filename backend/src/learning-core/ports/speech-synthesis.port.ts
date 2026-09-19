export type SpeechSynthesisRequest = {
  modelAlias: string
  text: string
  voice: string
  locale: 'en-GB'
}

export type SpeechSynthesisResult = {
  audio: Uint8Array
  contentType: string
}

export class SpeechSynthesisError extends Error {
  constructor(readonly code: 'speech_not_configured' | 'upstream_unavailable' | 'upstream_rejected' | 'invalid_gateway_response', message: string) {
    super(message)
    this.name = 'SpeechSynthesisError'
  }
}

export interface SpeechSynthesisPort {
  synthesize(request: SpeechSynthesisRequest): Promise<SpeechSynthesisResult>
}

export const SPEECH_SYNTHESIS_PORT = Symbol('SPEECH_SYNTHESIS_PORT')
