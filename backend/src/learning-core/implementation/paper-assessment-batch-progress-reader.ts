import { LearningCoreError } from '../public/v1'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import { PAPER_ASSESSMENT_BATCH_ITEM_PHASES, type PaperAssessmentBatchItemPhase, type PaperAssessmentBatchState } from './paper-assessment-batch-state'

type TeacherActor = { actorId: string, role: 'teacher' }

export type PaperAssessmentBatchProgress = {
  batchRef: string
  classRef: `class:${number}`
  unitRef: `lesson:${number}`
  stateVersion: number
  total: number
  phaseCounts: Record<PaperAssessmentBatchItemPhase, number>
  items: Array<{
    itemRef: string
    learnerRef: `student:${number}`
    phase: PaperAssessmentBatchItemPhase
    attemptBound: boolean
  }>
  expired: boolean
}

/** Private #95 read model. All ownership and persisted-state decoding remain in PaperAssessmentBatchHandler. */
export class PaperAssessmentBatchProgressReader {
  constructor(
    private readonly batches: PaperAssessmentBatchHandler,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async read(actor: TeacherActor, batchRef: string): Promise<PaperAssessmentBatchProgress> {
    const batch = await this.batches.read(actor, batchRef)
    return this.project(batch)
  }

  private project(batch: PaperAssessmentBatchState): PaperAssessmentBatchProgress {
    if (batch.assessmentKind !== 'micro_3') {
      throw new LearningCoreError('unsupported_assessment_kind', '整卷批次进度尚未开放')
    }
    const items = [...batch.items].sort((left, right) => left.ordinal - right.ordinal)
    if (items.length === 0 || items.some((item, index) => item.ordinal !== index + 1)) {
      throw new LearningCoreError('dependency_unavailable', '试卷批次成员顺序不一致')
    }
    const phaseCounts = Object.fromEntries(PAPER_ASSESSMENT_BATCH_ITEM_PHASES.map(phase => [phase, 0])) as Record<PaperAssessmentBatchItemPhase, number>
    for (const item of items) phaseCounts[item.phase] += 1
    const total = items.length
    if (Object.values(phaseCounts).reduce((sum, count) => sum + count, 0) !== total) {
      throw new LearningCoreError('dependency_unavailable', '试卷批次进度不一致')
    }
    return {
      batchRef: batch.batchRef,
      classRef: batch.classRef,
      unitRef: batch.unitRef,
      stateVersion: batch.stateVersion,
      total,
      phaseCounts,
      items: items.map(item => ({
        itemRef: item.itemRef,
        learnerRef: item.learnerRef,
        phase: item.phase,
        attemptBound: item.attemptRef !== undefined,
      })),
      expired: batch.expiresAt !== undefined && batch.expiresAt.getTime() <= this.now().getTime(),
    }
  }
}
