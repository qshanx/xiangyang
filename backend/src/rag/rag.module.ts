import { Module } from '@nestjs/common'
import { EmbeddingService } from './embedding.service'
import { RetrievalService } from './retrieval.service'
import { LlmService } from './llm.service'
import { SourceCitationService } from './source-citation.service'

@Module({
  providers: [EmbeddingService, RetrievalService, LlmService, SourceCitationService],
  exports: [EmbeddingService, RetrievalService, LlmService, SourceCitationService],
})
export class RagModule {}
