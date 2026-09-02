import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { LessonTextbookEvidenceReader } from '../implementation/lesson-grounded-question-supply'

type VersionedEvidenceStore = {
  knowledgePoint: { findUnique(args: unknown): Promise<{ id: number; chapterId: number } | null> }
  courseContentScopeBinding: {
    findMany(args: unknown): Promise<Array<{
      documentVersion: { id: number; versionRef: string; status: string }
      outlineVersion: { outlineRef: string; pageStart: number | null; pageEnd: number | null } | null
      sectionVersion: { sectionRef: string; pageNumber: number | null } | null
    }>>
  }
  documentVersionContent: {
    findMany(args: unknown): Promise<Array<{ contentRef: string; content: string; pageNumber: number | null }>>
  }
}

/**
 * Reads the immutable source rows only through the lesson's active binding.
 * A section scope is an exact page fence; an outline scope is a closed page
 * range. An unbounded document binding is intentionally not evidence for T2.
 */
export class PrismaVersionedLessonEvidenceReader implements LessonTextbookEvidenceReader {
  constructor(private readonly store: VersionedEvidenceStore) {}

  async read(input: { lessonRef: string; knowledgePointRef: string }) {
    const lessonId = readCanonicalNumericLearningRef(input.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(input.knowledgePointRef, 'knowledge-point')
    if (lessonId === null || knowledgePointId === null) return { status: 'scope_invalid' as const }
    try {
      const point = await this.store.knowledgePoint.findUnique({ where: { id: knowledgePointId }, select: { id: true, chapterId: true } })
      if (!point || point.chapterId !== lessonId) return { status: 'scope_invalid' as const }
      const bindings = await this.store.courseContentScopeBinding.findMany({
        where: { lessonId, status: 'active', documentVersion: { status: 'ready' } },
        select: {
          documentVersion: { select: { id: true, versionRef: true, status: true } },
          outlineVersion: { select: { outlineRef: true, pageStart: true, pageEnd: true } },
          sectionVersion: { select: { sectionRef: true, pageNumber: true } },
        },
      })
      if (!bindings.length) return { status: 'unavailable' as const }
      const sourceRefs: string[] = []
      const excerpts: Array<{ excerptRef: string; text: string; pageNumber?: number }> = []
      for (const binding of bindings) {
        const pageFence = binding.sectionVersion?.pageNumber === null || binding.sectionVersion?.pageNumber === undefined
          ? binding.outlineVersion?.pageStart !== null && binding.outlineVersion?.pageStart !== undefined
            && binding.outlineVersion?.pageEnd !== null && binding.outlineVersion?.pageEnd !== undefined
            ? { gte: binding.outlineVersion.pageStart, lte: binding.outlineVersion.pageEnd }
            : null
          : binding.sectionVersion.pageNumber
        if (pageFence === null) return { status: 'scope_invalid' as const }
        const contents = await this.store.documentVersionContent.findMany({
          where: { documentVersionId: binding.documentVersion.id, pageNumber: pageFence },
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          take: 8,
          select: { contentRef: true, content: true, pageNumber: true },
        })
        if (!contents.length) continue
        sourceRefs.push(binding.documentVersion.versionRef)
        if (binding.outlineVersion) sourceRefs.push(binding.outlineVersion.outlineRef)
        if (binding.sectionVersion) sourceRefs.push(binding.sectionVersion.sectionRef)
        for (const content of contents) {
          if (!content.content.trim()) continue
          sourceRefs.push(content.contentRef)
          excerpts.push({ excerptRef: content.contentRef, text: content.content, ...(content.pageNumber === null ? {} : { pageNumber: content.pageNumber }) })
        }
      }
      if (!excerpts.length) return { status: 'unavailable' as const }
      return {
        status: 'ready' as const,
        lessonRef: input.lessonRef,
        knowledgePointRef: input.knowledgePointRef,
        sourceRefs: [...new Set(sourceRefs)],
        excerpts,
      }
    } catch {
      return { status: 'unavailable' as const }
    }
  }
}
