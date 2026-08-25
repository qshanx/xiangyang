import type {
  AvailableLearningMaterial,
  ContentCatalog,
  ContentCatalogQuery,
} from '../public/v1'
import type { ContentAccess } from '../implementation/content-access'
import { isCanonicalContentRequesterRef } from '../implementation/canonical-content-supply'

type ContentCatalogStore = {
  subject: {
    findFirst(args: unknown): Promise<{ id: number; name: string } | null>
  }
  knowledgeBase: {
    findMany(args: unknown): Promise<Array<{
      id: number
      name: string
      description: string | null
      version: string | null
      sortOrder: number
      grade: { name: string } | null
      textbook: { name: string } | null
      _count: { documents: number }
    }>>
  }
}

export class PrismaContentCatalog implements ContentCatalog {
  constructor(
    private readonly store: ContentCatalogStore,
    private readonly access: ContentAccess,
  ) {}

  async listAvailable(query: ContentCatalogQuery): Promise<AvailableLearningMaterial[]> {
    const subjectName = query.subject.trim()
    if (!subjectName || !isCanonicalContentRequesterRef(query.requesterRef)) return []
    try {
      const subject = await this.store.subject.findFirst({
        where: { name: subjectName, isActive: 1 },
        select: { id: true, name: true },
      })
      if (!subject) return []
      const candidates = await this.store.knowledgeBase.findMany({
        where: {
          subjectId: subject.id,
          isActive: 1,
          parseStatus: 2,
          embeddingStatus: 2,
          totalChunks: { gt: 0 },
        },
        select: {
          id: true,
          name: true,
          description: true,
          version: true,
          sortOrder: true,
          grade: { select: { name: true } },
          textbook: { select: { name: true } },
          _count: { select: { documents: { where: { qualityStatus: { not: 3 } } } } },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      })
      const visible = await Promise.all(candidates.map(async candidate => {
        if (candidate._count.documents === 0) return null
        const allowed = await this.access.canAccess({
          actorRef: query.requesterRef,
          action: 'content.read',
          targetRef: `knowledge-base:${candidate.id}`,
        })
        if (!allowed) return null
        return {
          contentRef: `knowledge-base:${candidate.id}`,
          title: candidate.name,
          description: candidate.description,
          subject: subject.name,
          grade: candidate.grade?.name ?? null,
          textbook: candidate.textbook?.name ?? null,
          version: candidate.version,
          availableDocumentCount: candidate._count.documents,
        }
      }))
      return visible.filter((item): item is AvailableLearningMaterial => item !== null)
    } catch {
      return []
    }
  }
}
