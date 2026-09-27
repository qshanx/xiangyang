import { Module } from '@nestjs/common'
import { HttpVoiceTranscriptionAdapter } from '../learning-core/adapters/ai-gateway/http-voice-transcription.adapter'
import { gatewayRuntimeConfig } from '../learning-core/adapters/ai-gateway/gateway-runtime-config'
import { VOICE_TRANSCRIPTION_PORT } from '../learning-core/ports/voice-transcription.port'

@Module({
  providers: [{
    provide: VOICE_TRANSCRIPTION_PORT,
    useFactory: () => {
      const config = gatewayRuntimeConfig(process.env)
      return new HttpVoiceTranscriptionAdapter({
        baseUrl: config.baseUrl,
        accessSecret: config.accessSecret,
        timeoutMs: config.timeoutMs,
      })
    },
  }],
  exports: [VOICE_TRANSCRIPTION_PORT],
})
export class VoiceTranscriptionGatewayNestModule {}
