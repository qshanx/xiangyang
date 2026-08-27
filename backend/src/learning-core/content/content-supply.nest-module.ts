import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { RagModule } from '../../rag/rag.module'
import { EmbeddingService } from '../../rag/embedding.service'
import { RetrievalService } from '../../rag/retrieval.service'
import { SourceCitationService } from '../../rag/source-citation.service'
import { PrismaContentAccessAdapter } from './adapters/prisma-content-access'
import { PrismaContentCatalog } from './adapters/prisma-content-catalog'
import { PrismaContentSupplyAdapter } from './adapters/prisma-content-supply'
import { CONTENT_ACCESS, type ContentAccess } from './implementation/content-access'
import {
  LEARNING_ROUND_CONTENT,
  PrismaLearningRoundContentSupply,
} from './implementation/learning-round-content'
import { CONTENT_CATALOG, CONTENT_SUPPLY } from './public/v1'

@Module({
  imports: [RagModule],
  providers: [
    {
      provide: CONTENT_ACCESS,
      useFactory: (prisma: PrismaClient) => new PrismaContentAccessAdapter(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: CONTENT_SUPPLY,
      useFactory: (
        prisma: PrismaClient,
        access: ContentAccess,
        embedder: EmbeddingService,
        retrieval: RetrievalService,
        citations: SourceCitationService,
      ) => new PrismaContentSupplyAdapter({
        store: prisma as any,
        canRead: (requesterRef, contentId) => access.canAccess({
          actorRef: requesterRef,
          action: 'content.read',
          targetRef: `knowledge-base:${contentId}`,
        }),
        isReady: contentIds => embedder.areKnowledgeBasesReady(contentIds),
        retrieval,
        citations,
      }),
      inject: ['PRISMA', CONTENT_ACCESS, EmbeddingService, RetrievalService, SourceCitationService],
    },
    {
      provide: CONTENT_CATALOG,
      useFactory: (prisma: PrismaClient, access: ContentAccess) => new PrismaContentCatalog(
        prisma as any,
        access,
      ),
      inject: ['PRISMA', CONTENT_ACCESS],
    },
    {
      provide: LEARNING_ROUND_CONTENT,
      useFactory: (prisma: PrismaClient, access: ContentAccess) => new PrismaLearningRoundContentSupply(prisma as any, access),
      inject: ['PRISMA', CONTENT_ACCESS],
    },
  ],
  exports: [CONTENT_CATALOG, CONTENT_SUPPLY, LEARNING_ROUND_CONTENT],
})
export class ContentSupplyNestModule {}
