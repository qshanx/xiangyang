import { LearningCoreError } from '../../public/v1/errors'
import type { PaperAssessmentBatchFinalizedOutcomeAvailability } from '../../implementation/paper-assessment-batch-result-aggregator'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

type AttemptRow = {
  id: number
  learnerId: number
  lessonId: number
  state: string
  operatorId: number
  operatorRole: string
  source: string
  authorizationScope: string
  teacherScope: unknown
  confirmationIdempotencyKey: string | null
  confirmationState: string | null
  confirmedByRef: string | null
  confirmationPayloadHash: string | null
  confirmationOutcome: unknown
  confirmedAt: Date | null
}

type PrismaStore = {
  paperAssessmentAttempt: {
    findMany(args: unknown): Promise<AttemptRow[]>
  }
}

export type PaperAssessmentBatchOutcomeSourceItem = {
  itemRef: string
  learnerRef: `student:${number}`
  attemptRef: string
}

/**
 * Private #95 bounded source. Its caller has already established batch ownership
 * and fixed membership; this source only verifies the linked #90 attempt receipt.
 */
export class PrismaPaperAssessmentBatchFinalizedOutcomeSource {
  constructor(private readonly prisma: PrismaStore) {}

  async read(input: {
    privacyOwnerRef: `teacher:${number}`
    classRef: `class:${number}`
    unitRef: `lesson:${number}`
    teachingScopeRef: `course-content-binding:${string}`
    items: readonly PaperAssessmentBatchOutcomeSourceItem[]
  }): Promise<PaperAssessmentBatchFinalizedOutcomeAvailability[]> {
    if (input.items.length > 60) this.invalid()
    const teacherId = requireCanonicalNumericLearningRef(input.privacyOwnerRef, 'teacher')
    requireCanonicalNumericLearningRef(input.classRef, 'class')
    const lessonId = requireCanonicalNumericLearningRef(input.unitRef, 'lesson')
    if (!/^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(input.teachingScopeRef)) this.invalid()
    const requested = this.requested(input.items)
    if (requested.length === 0) return []
    let rows: AttemptRow[]
    try {
      rows = await this.prisma.paperAssessmentAttempt.findMany({
        where: { id: { in: requested.map(item => item.attemptId) } },
        select: {
          id: true, learnerId: true, lessonId: true, state: true,
          operatorId: true, operatorRole: true, source: true, authorizationScope: true, teacherScope: true,
          confirmationIdempotencyKey: true, confirmationState: true, confirmedByRef: true,
          confirmationPayloadHash: true, confirmationOutcome: true, confirmedAt: true,
        },
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '试卷结果暂时不可读取')
    }
    const rowsById = new Map<number, AttemptRow>()
    for (const row of rows) {
      if (!Number.isSafeInteger(row.id) || !requested.some(item => item.attemptId === row.id) || rowsById.has(row.id)) this.invalid()
      rowsById.set(row.id, row)
    }
    return requested.map(item => {
      const row = rowsById.get(item.attemptId)
      if (!row) this.invalid()
      if (row.learnerId !== item.learnerId || row.lessonId !== lessonId) this.invalid()
      this.assertTeacherScope(row, { teacherId, classRef: input.classRef, teachingScopeRef: input.teachingScopeRef })
      return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: this.bucket(row, `teacher:${teacherId}`) }
    })
  }

  private requested(items: readonly PaperAssessmentBatchOutcomeSourceItem[]): Array<PaperAssessmentBatchOutcomeSourceItem & { learnerId: number, attemptId: number }> {
    const itemRefs = new Set<string>()
    const learnerRefs = new Set<string>()
    const attemptRefs = new Set<string>()
    return items.map(item => {
      if (!this.isItemRef(item.itemRef) || !this.isLearnerRef(item.learnerRef)
        || itemRefs.has(item.itemRef) || learnerRefs.has(item.learnerRef) || attemptRefs.has(item.attemptRef)) this.invalid()
      itemRefs.add(item.itemRef)
      learnerRefs.add(item.learnerRef)
      attemptRefs.add(item.attemptRef)
      return {
        ...item,
        learnerId: requireCanonicalNumericLearningRef(item.learnerRef, 'student'),
        attemptId: requireCanonicalNumericLearningRef(item.attemptRef, 'paper-assessment'),
      }
    })
  }

  private bucket(row: AttemptRow, teacherRef: `teacher:${number}`): 'finalized' | 'unconfirmed' | 'failed' {
    if (row.state === 'confirmed') {
      if (row.confirmationState !== 'confirmed'
        || row.confirmedByRef !== teacherRef
        || typeof row.confirmationIdempotencyKey !== 'string' || row.confirmationIdempotencyKey.length === 0
        || typeof row.confirmationPayloadHash !== 'string' || !/^[a-f0-9]{64}$/.test(row.confirmationPayloadHash)
        || !(row.confirmedAt instanceof Date) || Number.isNaN(row.confirmedAt.getTime())
        || !this.isOutcome(row.confirmationOutcome)) this.invalid()
      return 'finalized'
    }
    if (row.state === 'ocr_failed') {
      if (row.confirmationState !== null || row.confirmationOutcome !== null) this.invalid()
      return 'failed'
    }
    if (row.state === 'ocr_pending' || row.state === 'ocr_completed' || row.state === 'selection_ready') {
      if (row.confirmationState !== null && row.confirmationState !== 'claimed') this.invalid()
      if (row.confirmationOutcome !== null) this.invalid()
      return 'unconfirmed'
    }
    this.invalid()
  }

  private assertTeacherScope(row: AttemptRow, expected: { teacherId: number, classRef: string, teachingScopeRef: string }): void {
    if (row.operatorId !== expected.teacherId
      || row.operatorRole !== 'teacher'
      || row.source !== 'teacher_collected_upload'
      || row.authorizationScope !== 'teacher_class'
      || !this.isTeacherScope(row.teacherScope)
      || row.teacherScope.classRef !== expected.classRef
      || row.teacherScope.teachingScopeRef !== expected.teachingScopeRef) this.invalid()
  }

  private isTeacherScope(value: unknown): value is { classRef: string, teachingScopeRef: string } {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      && typeof (value as { classRef?: unknown }).classRef === 'string'
      && typeof (value as { teachingScopeRef?: unknown }).teachingScopeRef === 'string'
  }

  private isOutcome(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  }

  private isItemRef(value: unknown): value is string {
    return typeof value === 'string' && /^paper-assessment-batch-item:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
  }

  private isLearnerRef(value: unknown): value is `student:${number}` {
    return typeof value === 'string' && /^student:[1-9]\d*$/.test(value)
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '试卷批次结果关联不一致')
  }
}
