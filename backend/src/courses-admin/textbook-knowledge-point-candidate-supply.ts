export type LessonKnowledgePointCandidateEvidence = {
  status: 'ready'
  lessonRef: string
  sections: Array<{
    sectionVersionRef: string
    sourceRefs: string[]
    excerpts: Array<{ excerptRef: string; text: string; pageNumber?: number }>
  }>
} | {
  status: 'unavailable' | 'scope_invalid'
}

export interface LessonKnowledgePointCandidateEvidenceReader {
  read(input: { lessonRef: string }): Promise<LessonKnowledgePointCandidateEvidence>
}

export interface TextbookKnowledgePointCandidateGenerator {
  generate(input: {
    lessonRef: string
    sections: Array<{ excerpts: Array<{ excerptRef: string; text: string; pageNumber?: number }> }>
  }): Promise<unknown>
}

type CandidateManifest = {
  schemaVersion: 1
  reviewStatus: 'pending_human_review'
  lessonRef: string
  source: 'textbook_grounded_ai.v1'
  entries: Array<{
    sectionVersionRef: string
    name: string
    description: string
    difficulty: 1 | 2 | 3
    sortOrder: number
    sourceRefs: string[]
  }>
}

/**
 * Private operator capability. The model can propose a knowledge-point shape,
 * but only the server can attach an active textbook scope and source refs.
 */
export class TextbookKnowledgePointCandidateSupply {
  constructor(
    private readonly evidence: LessonKnowledgePointCandidateEvidenceReader,
    private readonly generator: TextbookKnowledgePointCandidateGenerator,
  ) {}

  async generate(input: { lessonRef: string }): Promise<
    | { status: 'ready'; manifest: CandidateManifest }
    | { status: 'unavailable'; code: 'TEXTBOOK_KNOWLEDGE_POINT_SCOPE_INVALID' | 'TEXTBOOK_KNOWLEDGE_POINT_EVIDENCE_UNAVAILABLE' | 'TEXTBOOK_KNOWLEDGE_POINT_GENERATED_INVALID' | 'TEXTBOOK_KNOWLEDGE_POINT_GENERATION_UNAVAILABLE' }
  > {
    if (!this.strictRef(input.lessonRef, 'lesson')) return { status: 'unavailable', code: 'TEXTBOOK_KNOWLEDGE_POINT_SCOPE_INVALID' }
    let evidence: LessonKnowledgePointCandidateEvidence
    try {
      evidence = await this.evidence.read({ lessonRef: input.lessonRef })
    } catch {
      return { status: 'unavailable', code: 'TEXTBOOK_KNOWLEDGE_POINT_EVIDENCE_UNAVAILABLE' }
    }
    if (evidence.status === 'scope_invalid') return { status: 'unavailable', code: 'TEXTBOOK_KNOWLEDGE_POINT_SCOPE_INVALID' }
    if (evidence.status !== 'ready' || evidence.lessonRef !== input.lessonRef || !this.evidenceIsValid(evidence)) {
      return { status: 'unavailable', code: 'TEXTBOOK_KNOWLEDGE_POINT_EVIDENCE_UNAVAILABLE' }
    }
    let generated: unknown
    try {
      generated = await this.generator.generate({
        lessonRef: input.lessonRef,
        sections: evidence.sections.map(section => ({ excerpts: section.excerpts })),
      })
    } catch {
      return { status: 'unavailable', code: 'TEXTBOOK_KNOWLEDGE_POINT_GENERATION_UNAVAILABLE' }
    }
    const entries = this.entries(generated, evidence)
    if (!entries) return { status: 'unavailable', code: 'TEXTBOOK_KNOWLEDGE_POINT_GENERATED_INVALID' }
    return {
      status: 'ready',
      manifest: { schemaVersion: 1, reviewStatus: 'pending_human_review', lessonRef: input.lessonRef, source: 'textbook_grounded_ai.v1', entries },
    }
  }

  private evidenceIsValid(evidence: Extract<LessonKnowledgePointCandidateEvidence, { status: 'ready' }>) {
    return evidence.sections.length > 0 && evidence.sections.length <= 16 && evidence.sections.every(section =>
      this.sectionRef(section.sectionVersionRef)
      && section.sourceRefs.length > 0
      && section.sourceRefs.every(ref => this.stableSourceRef(ref))
      && section.excerpts.length > 0
      && section.excerpts.length <= 8
      && section.excerpts.every(excerpt => this.stableSourceRef(excerpt.excerptRef) && section.sourceRefs.includes(excerpt.excerptRef) && this.bounded(excerpt.text, 1, 5000)),
    )
  }

  private entries(value: unknown, evidence: Extract<LessonKnowledgePointCandidateEvidence, { status: 'ready' }>): CandidateManifest['entries'] | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const items = (value as Record<string, unknown>).items
    if (!Array.isArray(items) || items.length < 1 || items.length > 48) return null
    const used = new Set<string>()
    const orders = new Map<number, number>()
    const entries: CandidateManifest['entries'] = []
    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null
      const candidate = item as Record<string, unknown>
      const sectionIndex = candidate.sectionIndex
      if (typeof sectionIndex !== 'number' || !Number.isSafeInteger(sectionIndex) || sectionIndex < 0 || sectionIndex >= evidence.sections.length
        || !this.bounded(candidate.name, 1, 200) || !this.bounded(candidate.description, 1, 4000)
        || ![1, 2, 3].includes(candidate.difficulty as number)) return null
      const section = evidence.sections[sectionIndex]
      const name = (candidate.name as string).trim()
      const identity = `${section.sectionVersionRef}:${name}`
      if (used.has(identity)) return null
      used.add(identity)
      const sortOrder = orders.get(sectionIndex) ?? 0
      orders.set(sectionIndex, sortOrder + 1)
      entries.push({
        sectionVersionRef: section.sectionVersionRef,
        name,
        description: (candidate.description as string).trim(),
        difficulty: candidate.difficulty as 1 | 2 | 3,
        sortOrder,
        sourceRefs: [...section.sourceRefs],
      })
    }
    return entries
  }

  private strictRef(value: unknown, prefix: string): value is string { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
  private sectionRef(value: unknown): value is string { return typeof value === 'string' && /^document-section-version:document-outline-version:document-version:[1-9]\d*:[1-9]\d*:[1-9]\d*:[^\s:]{1,20}$/.test(value) }
  private stableSourceRef(value: unknown): value is string { return typeof value === 'string' && /^(document-version|document-outline-version|document-section-version|document-content-version|document-block-version|document-chunk-version):[A-Za-z0-9:_-]+$/.test(value) && value.length <= 220 }
  private bounded(value: unknown, min: number, max: number): value is string { return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max }
}
