import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { RagModule } from '../rag/rag.module'
import { CHAT_COMPLETION_PORT, type ChatCompletionPort } from '../learning-core/ports/chat-completion.port'
import { PrismaGuardianGuidanceCache } from './adapters/prisma/prisma-guardian-guidance-cache'
import { GuardianGuidanceHandler } from './implementation/guardian-guidance-handler'
import { GUARDIAN_GUIDANCE } from './public/v1'

@Module({
  imports: [RagModule],
  providers: [
    {
      provide: PrismaGuardianGuidanceCache,
      useFactory: (prisma: PrismaClient) => new PrismaGuardianGuidanceCache(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: GuardianGuidanceHandler,
      useFactory: (cache: PrismaGuardianGuidanceCache, chatCompletion: ChatCompletionPort) => new GuardianGuidanceHandler(
        cache,
        chatCompletion,
        {
          enabled: process.env.GUARDIAN_GUIDANCE_AI_GATEWAY_ENABLED === 'true',
          modelAlias: process.env.GUARDIAN_GUIDANCE_MODEL_ALIAS || '',
        },
      ),
      inject: [PrismaGuardianGuidanceCache, CHAT_COMPLETION_PORT],
    },
    { provide: GUARDIAN_GUIDANCE, useExisting: GuardianGuidanceHandler },
  ],
  exports: [GUARDIAN_GUIDANCE],
})
export class GuardianGuidanceNestModule {}
