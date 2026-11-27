import type { Prisma } from '@prisma/client'

export const learnerMaterialDocumentWhere = { qualityStatus: { not: 3 } } satisfies Prisma.KnowledgeDocumentWhereInput

export const learnerMaterialCatalogWhere = {
  isActive: 1,
  parseStatus: 2,
  embeddingStatus: 2,
  totalChunks: { gt: 0 },
  subjectId: { not: null },
  documents: { some: learnerMaterialDocumentWhere },
} satisfies Prisma.KnowledgeBaseWhereInput
