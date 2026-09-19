import { Module } from '@nestjs/common'
import { EmbeddingService } from './embedding.service'
import { RetrievalService } from './retrieval.service'
import { LlmService } from './llm.service'
import { SourceCitationService } from './source-citation.service'
import { CHAT_COMPLETION_PORT } from '../learning-core/ports/chat-completion.port'
import { EMBEDDING_PORT } from '../learning-core/ports/embedding.port'
import { HttpChatCompletionAdapter } from '../learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { HttpEmbeddingAdapter } from '../learning-core/adapters/ai-gateway/http-embedding.adapter'
import { HttpSpeechSynthesisAdapter } from '../learning-core/adapters/ai-gateway/http-speech-synthesis.adapter'
import { SPEECH_SYNTHESIS_PORT } from '../learning-core/ports/speech-synthesis.port'
import { AdapterRegistryModule } from '../ai-models/adapters/adapter-registry.module'
import { OutlineModule } from '../outline/outline.module'
import {
  ChatGatewayRouting,
  COURSES_ADMIN_CHAT_GATEWAY_ROUTING,
  STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING,
  STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING,
  TEACHBACK_CHAT_GATEWAY_ROUTING,
  wrongQuestionGatewayRoutingFromEnv,
} from '../learning-core/adapters/ai-gateway/chat-gateway-routing'

@Module({
  imports: [AdapterRegistryModule, OutlineModule],
  providers: [
    EmbeddingService,
    RetrievalService,
    LlmService,
    SourceCitationService,
    {
      provide: CHAT_COMPLETION_PORT,
      useFactory: () => new HttpChatCompletionAdapter({
        baseUrl: process.env.FOREIGN_AI_GATEWAY_URL,
        accessSecret: process.env.AI_GATEWAY_SECRET,
        timeoutMs: Number(process.env.AI_GATEWAY_REQUEST_TIMEOUT_MS) || 45000,
      }),
    },
    {
      provide: EMBEDDING_PORT,
      useFactory: () => new HttpEmbeddingAdapter({
        baseUrl: process.env.FOREIGN_AI_GATEWAY_URL,
        accessSecret: process.env.AI_GATEWAY_SECRET,
        timeoutMs: Number(process.env.AI_GATEWAY_REQUEST_TIMEOUT_MS) || 45000,
      }),
    },
    {
      provide: SPEECH_SYNTHESIS_PORT,
      useFactory: () => new HttpSpeechSynthesisAdapter({
        baseUrl: process.env.FOREIGN_AI_GATEWAY_URL,
        accessSecret: process.env.AI_GATEWAY_SECRET,
        modelAlias: process.env.AI_GATEWAY_TTS_MODEL_ALIAS || 'student-en-gb',
        timeoutMs: Number(process.env.AI_GATEWAY_REQUEST_TIMEOUT_MS) || 45000,
      }),
    },
    {
      provide: ChatGatewayRouting,
      useFactory: () => ChatGatewayRouting.fromEnv(process.env),
    },
    {
      provide: COURSES_ADMIN_CHAT_GATEWAY_ROUTING,
      useFactory: () => ChatGatewayRouting.fromEnv(process.env, 'COURSES_ADMIN_AI_GATEWAY_ENABLED'),
    },
    {
      provide: STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING,
      useFactory: () => ChatGatewayRouting.fromEnv(process.env, 'STUDENT_V1_SSE_AI_GATEWAY_ENABLED'),
    },
    {
      provide: STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING,
      useFactory: () => wrongQuestionGatewayRoutingFromEnv(process.env),
    },
    {
      provide: TEACHBACK_CHAT_GATEWAY_ROUTING,
      useFactory: () => ChatGatewayRouting.fromEnv(process.env, 'TEACHBACK_AI_GATEWAY_ENABLED'),
    },
  ],
  exports: [
    EmbeddingService,
    RetrievalService,
    LlmService,
    SourceCitationService,
    CHAT_COMPLETION_PORT,
    SPEECH_SYNTHESIS_PORT,
    ChatGatewayRouting,
    COURSES_ADMIN_CHAT_GATEWAY_ROUTING,
    STUDENT_WRONG_QUESTION_AI_GATEWAY_ROUTING,
    STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING,
    TEACHBACK_CHAT_GATEWAY_ROUTING,
  ],
})
export class RagModule {}
