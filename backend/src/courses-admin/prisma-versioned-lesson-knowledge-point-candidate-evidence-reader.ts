import { readCanonicalNumericLearningRef } from '../learning-core/implementation/canonical-learning-ref'
import type {
  LessonKnowledgePointCandidateEvidenceReader,
} from './textbook-knowledge-point-candidate-supply'

type CandidateEvidenceStore = {
  chapter: { findUnique(args: unknown): Promise<{ id: number; type: string } | null> }
  courseContentScopeBinding: {
    findMany(args: unknown): Promise<Array<{
      documentVersion: { id: number; versionRef: string; status: string }
      outlineVersion: { outlineRef: string } | null
      sectionVersion: { sectionRef: string; pageNumber: number | null } | null
    }>>
  }
  documentVersionContent: {
    findMany(args: unknown): Promise<Array<{ contentRef: string; content: string; pageNumber: number | null }>>
  }
}

/** Reads immutable, section-bounded textbook text for operator-only AI proposals. */
export class PrismaVersionedLessonKnowledgePointCandidateEvidenceReader implements LessonKnowledgePointCandidateEvidenceReader {
  constructor(private readonly store: CandidateEvidenceStore) {}

  async read(input: { lessonRef: string }) {
    const lessonId = readCanonicalNumericLearningRef(input.lessonRef, 'lesson')
    if (lessonId === null) return { status: 'scope_invalid' as const }
    try {
      const lesson = await this.store.chapter.findUnique({ where: { id: lessonId }, select: { id: true, type: true } })
      if (!lesson || lesson.type !== 'lesson') return { status: 'scope_invalid' as const }
      const bindings = await this.store.courseContentScopeBinding.findMany({
        where: { lessonId, status: 'active', documentVersion: { status: 'ready' } },
        select: {
          documentVersion: { select: { id: true, versionRef: true, status: true } },
          outlineVersion: { select: { outlineRef: true } },
          sectionVersion: { select: { sectionRef: true, pageNumber: true } },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
      if (!bindings.length) return { status: 'unavailable' as const }
      const sections: Array<{
        sectionVersionRef: string
        sourceRefs: string[]
        excerpts: Array<{ excerptRef: string; text: string; pageNumber?: number }>
      }> = []
      for (const binding of bindings) {
        if (!binding.outlineVersion || !binding.sectionVersion || binding.sectionVersion.pageNumber === null) return { status: 'scope_invalid' as const }
        const contents = await this.store.documentVersionContent.findMany({
          where: { documentVersionId: binding.documentVersion.id, pageNumber: binding.sectionVersion.pageNumber },
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          take: 8,
          select: { contentRef: true, content: true, pageNumber: true },
        })
        const excerpts = contents
          .filter(content => content.content.trim().length > 0)
          .map(content => ({ excerptRef: content.contentRef, text: content.content, ...(content.pageNumber === null ? {} : { pageNumber: content.pageNumber }) }))
        if (!excerpts.length) continue
        sections.push({
          sectionVersionRef: binding.sectionVersion.sectionRef,
          sourceRefs: [
            binding.documentVersion.versionRef,
            binding.outlineVersion.outlineRef,
            binding.sectionVersion.sectionRef,
            ...excerpts.map(excerpt => excerpt.excerptRef),
          ],
          excerpts,
        })
      }
      if (!sections.length) return { status: 'unavailable' as const }
      return { status: 'ready' as const, lessonRef: input.lessonRef, sections }
    } catch {
      return { status: 'unavailable' as const }
    }
  }
}
