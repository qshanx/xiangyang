import { RagModule } from '../rag/rag.module'
import { Module } from '@nestjs/common'
import { AiRouterService } from './ai-router.service'

@Module({
  imports: [RagModule],
  providers: [AiRouterService],
  exports: [AiRouterService],
})
export class AiModule {}
