import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { RagModule } from '../../rag/rag.module'
import { EmbeddingService } from '../../rag/embedding.service'
import { RetrievalService } from '../../rag/retrieval.service'
import { SourceCitationService } from '../../rag/source-citation.service'
import { getStudentAccessibleKbIds } from '../../student/student-kb-access'
import { PrismaContentSupplyAdapter } from './adapters/prisma-content-supply'
import { CONTENT_SUPPLY } from './public/v1'

@Module({
  imports: [RagModule],
  providers: [{
    provide: CONTENT_SUPPLY,
    useFactory: (
      prisma: PrismaClient,
      embedder: EmbeddingService,
      retrieval: RetrievalService,
      citations: SourceCitationService,
    ) => new PrismaContentSupplyAdapter({
      store: prisma as any,
      canRead: async (requesterRef, contentId) => {
        const requesterId = readRequesterId(requesterRef)
        if (!requesterId) return false
        return (await getStudentAccessibleKbIds(prisma, requesterId)).has(contentId)
      },
      isReady: contentIds => embedder.areKnowledgeBasesReady(contentIds),
      retrieval,
      citations,
    }),
    inject: ['PRISMA', EmbeddingService, RetrievalService, SourceCitationService],
  }],
  exports: [CONTENT_SUPPLY],
})
export class ContentSupplyNestModule {}

function readRequesterId(requesterRef: string): number | null {
  const value = Number(requesterRef.slice('student:'.length))
  return requesterRef.startsWith('student:') && Number.isInteger(value) && value > 0 ? value : null
}
