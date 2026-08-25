import type {
  AvailableLearningMaterial,
  ContentCatalog,
  ContentCatalogQuery,
  ContentOutlineQuery,
  LearningMaterialOutline,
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
    findUnique(args: unknown): Promise<{
      id: number
      isActive: number
      parseStatus: number
      embeddingStatus: number
    } | null>
  }
  knowledgeDocument: {
    findMany(args: unknown): Promise<Array<{
      id: number
      fileName: string
      outlines: Array<{
        id: number
        chapterLabel: string
        chapterTitle: string
        pageStart: number | null
        pageEnd: number | null
        sections: Array<{
          id: number
          sectionNo: string
          sectionTitle: string
          pageNumber: number | null
        }>
      }>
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

  async readOutline(query: ContentOutlineQuery): Promise<LearningMaterialOutline[]> {
    if (!isCanonicalContentRequesterRef(query.requesterRef)) return []
    const contentId = this.readContentId(query.contentRef)
    if (contentId === null) return []
    try {
      const [content, allowed] = await Promise.all([
        this.store.knowledgeBase.findUnique({
          where: { id: contentId },
          select: { id: true, isActive: true, parseStatus: true, embeddingStatus: true },
        }),
        this.access.canAccess({
          actorRef: query.requesterRef,
          action: 'content.read',
          targetRef: query.contentRef,
        }),
      ])
      if (!allowed || !content || content.isActive !== 1 || content.parseStatus !== 2) return []
      const documents = await this.store.knowledgeDocument.findMany({
        where: { knowledgeBaseId: contentId, qualityStatus: { not: 3 } },
        select: {
          id: true,
          fileName: true,
          outlines: {
            select: {
              id: true,
              chapterLabel: true,
              chapterTitle: true,
              pageStart: true,
              pageEnd: true,
              sections: {
                select: { id: true, sectionNo: true, sectionTitle: true, pageNumber: true },
                orderBy: { sortOrder: 'asc' },
              },
            },
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: { id: 'asc' },
      })
      return documents.map(document => ({
        documentRef: `document:${document.id}`,
        title: document.fileName,
        chapters: document.outlines.map(chapter => ({
          chapterRef: `document-outline:${chapter.id}`,
          label: chapter.chapterLabel,
          title: chapter.chapterTitle,
          pageStart: chapter.pageStart,
          pageEnd: chapter.pageEnd,
          sections: chapter.sections.map(section => ({
            sectionRef: `document-section:${section.id}`,
            label: section.sectionNo,
            title: section.sectionTitle,
            page: section.pageNumber,
          })),
        })),
      }))
    } catch {
      return []
    }
  }

  private readContentId(ref: string): number | null {
    const match = /^knowledge-base:([1-9]\d*)$/.exec(ref)
    if (!match) return null
    const id = Number(match[1])
    return Number.isSafeInteger(id) ? id : null
  }
}
