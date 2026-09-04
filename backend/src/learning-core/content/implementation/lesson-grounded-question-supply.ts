export type TextbookQuestionSourceType = 'textbook_extract' | 'textbook_aligned_ai_practice' | 'textbook_variant'

/** Nest-private capability; deliberately absent from content/public/v1. */
export const LESSON_GROUNDED_QUESTION_SUPPLY = Symbol('LESSON_GROUNDED_QUESTION_SUPPLY')

export type LessonTextbookEvidence = {
  status: 'ready'
  lessonRef: string
  knowledgePointRef: string
  sourceRefs: string[]
  excerpts: Array<{ excerptRef: string; text: string; pageNumber?: number }>
} | {
  status: 'unavailable' | 'scope_invalid'
}

type GeneratedQuestion = {
  type: 'choice' | 'single_choice' | 'true_false' | 'fill_blank'
  stem: string
  options?: Array<{ label: string; content: string }>
  answer: string
  answerValidation: { kind: 'exact'; expected: string } | { kind: 'rubric'; points: string[] }
  analysis?: string
  difficulty: 1 | 2 | 3
}

export type GroundedQuestionDraft = GeneratedQuestion & {
  lessonRef: string
  knowledgePointRef: string
  sourceType: TextbookQuestionSourceType
  sourceRefs: string[]
  generationLabel: string
  actorId: number
}

export interface LessonTextbookEvidenceReader {
  read(input: { lessonRef: string; knowledgePointRef: string }): Promise<LessonTextbookEvidence>
}

export interface TextbookQuestionGenerator {
  generate(input: {
    sourceType: TextbookQuestionSourceType
    lessonRef: string
    knowledgePointRef: string
    excerpts: Array<{ excerptRef: string; text: string; pageNumber?: number }>
  }): Promise<unknown>
}

export interface GroundedQuestionDraftStore {
  saveDraft(draft: GroundedQuestionDraft): Promise<{ questionRef: string }>
}

/**
 * Private T2 content owner. It does not expose HTTP and it does not make a
 * generated draft available to learners; the existing review/publish flow is
 * still the only path into QuestionSupply.
 */
export class LessonGroundedQuestionSupply {
  constructor(
    private readonly evidence: LessonTextbookEvidenceReader,
    private readonly generator: TextbookQuestionGenerator,
    private readonly drafts: GroundedQuestionDraftStore,
  ) {}

  async generate(input: { lessonRef: string; knowledgePointRef: string; sourceType: TextbookQuestionSourceType; actorId: number }): Promise<
    | { status: 'ready'; questionRefs: string[] }
    | { status: 'unavailable'; code: 'TEXTBOOK_EVIDENCE_UNAVAILABLE' | 'TEXTBOOK_SCOPE_INVALID' | 'GENERATED_QUESTION_INVALID' | 'QUESTION_GENERATION_UNAVAILABLE' }
  > {
    if (!this.strictRef(input.lessonRef, 'lesson') || !this.strictRef(input.knowledgePointRef, 'knowledge-point')
      || !['textbook_extract', 'textbook_aligned_ai_practice', 'textbook_variant'].includes(input.sourceType)
      || !Number.isSafeInteger(input.actorId) || input.actorId < 1) {
      return { status: 'unavailable', code: 'TEXTBOOK_SCOPE_INVALID' }
    }
    let evidence: LessonTextbookEvidence
    try {
      evidence = await this.evidence.read({ lessonRef: input.lessonRef, knowledgePointRef: input.knowledgePointRef })
    } catch {
      return { status: 'unavailable', code: 'TEXTBOOK_EVIDENCE_UNAVAILABLE' }
    }
    if (evidence.status === 'scope_invalid') return { status: 'unavailable', code: 'TEXTBOOK_SCOPE_INVALID' }
    if (evidence.status !== 'ready' || evidence.lessonRef !== input.lessonRef || evidence.knowledgePointRef !== input.knowledgePointRef
      || !this.validEvidence(evidence)) return { status: 'unavailable', code: 'TEXTBOOK_EVIDENCE_UNAVAILABLE' }

    let generated: unknown
    try {
      generated = await this.generator.generate({
        sourceType: input.sourceType,
        lessonRef: input.lessonRef,
        knowledgePointRef: input.knowledgePointRef,
        excerpts: evidence.excerpts,
      })
    } catch {
      return { status: 'unavailable', code: 'QUESTION_GENERATION_UNAVAILABLE' }
    }
    const question = this.question(generated)
    if (!question) return { status: 'unavailable', code: 'GENERATED_QUESTION_INVALID' }
    try {
      const saved = await this.drafts.saveDraft({
        ...question,
        lessonRef: input.lessonRef,
        knowledgePointRef: input.knowledgePointRef,
        sourceType: input.sourceType,
        sourceRefs: [...evidence.sourceRefs],
        generationLabel: this.label(input.sourceType),
        actorId: input.actorId,
      })
      if (!this.strictRef(saved.questionRef, 'question')) return { status: 'unavailable', code: 'QUESTION_GENERATION_UNAVAILABLE' }
      return { status: 'ready', questionRefs: [saved.questionRef] }
    } catch {
      return { status: 'unavailable', code: 'QUESTION_GENERATION_UNAVAILABLE' }
    }
  }

  private validEvidence(evidence: Extract<LessonTextbookEvidence, { status: 'ready' }>) {
    if (!evidence.sourceRefs.length || !evidence.excerpts.length || evidence.sourceRefs.some(ref => !this.stableSourceRef(ref))) return false
    const excerptRefs = new Set(evidence.excerpts.map(excerpt => excerpt.excerptRef))
    return evidence.excerpts.every(excerpt => typeof excerpt.text === 'string' && excerpt.text.trim().length > 0
      && this.stableSourceRef(excerpt.excerptRef) && evidence.sourceRefs.includes(excerpt.excerptRef) && excerptRefs.has(excerpt.excerptRef))
  }

  private question(value: unknown): GeneratedQuestion | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const candidate = value as Record<string, unknown>
    const type = candidate.type
    const stem = candidate.stem
    const answer = candidate.answer
    const difficulty = candidate.difficulty
    if (!['choice', 'single_choice', 'true_false', 'fill_blank'].includes(String(type))
      || !this.bounded(stem, 1, 2000) || !this.bounded(answer, 1, 500) || ![1, 2, 3].includes(difficulty as number)) return null
    const answerValidation = this.answerValidation(candidate.answerValidation, answer)
    if (!answerValidation) return null
    const options = candidate.options === undefined ? undefined : this.options(candidate.options)
    if (candidate.options !== undefined && !options) return null
    if ((type === 'choice' || type === 'single_choice' || type === 'true_false') && (!options?.length || !options.some(option => option.label === (answer as string).trim()))) return null
    if (type === 'fill_blank' && options !== undefined) return null
    return {
      type: type as GeneratedQuestion['type'], stem: (stem as string).trim(), answer: (answer as string).trim(), answerValidation,
      ...(options ? { options } : {}), ...(this.bounded(candidate.analysis, 1, 4000) ? { analysis: (candidate.analysis as string).trim() } : {}),
      difficulty: difficulty as 1 | 2 | 3,
    }
  }

  private answerValidation(value: unknown, answer: unknown): GeneratedQuestion['answerValidation'] | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const candidate = value as Record<string, unknown>
    if (candidate.kind === 'exact' && this.bounded(candidate.expected, 1, 500)
      && (candidate.expected as string).trim() === (answer as string).trim()) return { kind: 'exact', expected: (candidate.expected as string).trim() }
    if (candidate.kind === 'rubric' && Array.isArray(candidate.points) && candidate.points.length > 0 && candidate.points.length <= 12
      && candidate.points.every(point => this.bounded(point, 1, 500))) return { kind: 'rubric', points: candidate.points.map(point => (point as string).trim()) }
    return null
  }

  private options(value: unknown): Array<{ label: string; content: string }> | null {
    if (!Array.isArray(value) || value.length < 2 || value.length > 6) return null
    const labels = new Set<string>()
    const options: Array<{ label: string; content: string }> = []
    for (const item of value) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null
      const option = item as Record<string, unknown>
      if (!this.bounded(option.label, 1, 10) || !this.bounded(option.content, 1, 1000) || labels.has((option.label as string).trim())) return null
      labels.add((option.label as string).trim())
      options.push({ label: (option.label as string).trim(), content: (option.content as string).trim() })
    }
    return options
  }

  private label(sourceType: TextbookQuestionSourceType) {
    return sourceType === 'textbook_extract' ? '教材来源题'
      : sourceType === 'textbook_variant' ? '教材变式题'
        : '教材对齐 AI 练习'
  }

  private strictRef(value: unknown, prefix: string): value is string { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
  private stableSourceRef(value: unknown): value is string { return typeof value === 'string' && /^(document-version|document-outline-version|document-section-version|document-content-version|document-block-version|document-chunk-version):[A-Za-z0-9:_-]+$/.test(value) && value.length <= 220 }
  private bounded(value: unknown, min: number, max: number): value is string { return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max }
}
