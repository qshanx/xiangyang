export type VoiceTranscriptionRequest = {
  modelAlias: string
  audio: Uint8Array
  fileName: string
  contentType: string
  language: 'zh'
  timeoutMs?: number
  signal?: AbortSignal
}

export type VoiceTranscriptionResult = {
  text: string
}

export class VoiceTranscriptionError extends Error {
  constructor(
    readonly code: 'voice_not_configured' | 'no_speech' | 'upstream_unavailable' | 'upstream_rejected' | 'invalid_gateway_response',
    message: string,
  ) {
    super(message)
    this.name = 'VoiceTranscriptionError'
  }
}

export interface VoiceTranscriptionPort {
  transcribe(request: VoiceTranscriptionRequest): Promise<VoiceTranscriptionResult>
  isModelAvailable?(modelAlias: string, signal?: AbortSignal): Promise<boolean>
}

export const VOICE_TRANSCRIPTION_PORT = Symbol('VOICE_TRANSCRIPTION_PORT')
