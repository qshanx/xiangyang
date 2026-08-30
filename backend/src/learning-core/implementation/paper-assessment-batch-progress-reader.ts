import { LearningCoreError } from '../public/v1'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import { PAPER_ASSESSMENT_BATCH_ITEM_PHASES, type PaperAssessmentBatchItemPhase, type PaperAssessmentBatchState } from './paper-assessment-batch-state'
import type { ReviewedWholePaperState } from './reviewed-whole-paper-state'

type TeacherActor = { actorId: string, role: 'teacher' }

export type PaperAssessmentBatchProgress = {
  batchRef: string
  classRef: `class:${number}`
  assessmentKind: 'micro_3' | 'reviewed_whole_paper'
  unitRef?: `lesson:${number}`
  bindingRef?: `course-content-binding:${string}`
  courseRef?: `course:${number}`
  stateVersion: number
  total: number
  phaseCounts: Record<PaperAssessmentBatchItemPhase, number>
  items: Array<{
    itemRef: string
    learnerRef: `student:${number}`
    phase: PaperAssessmentBatchItemPhase
    attemptBound: boolean
    child?: { state: ReviewedWholePaperState, nextAction: 'wait' | 'retry' | 'review' | 'confirm' | 'completed', attemptRef: string }
  }>
  expired: boolean
}

/** Private read model. All ownership and persisted-state decoding remain in PaperAssessmentBatchHandler. */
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
      assessmentKind: batch.assessmentKind,
      ...(batch.assessmentKind === 'micro_3'
        ? { unitRef: batch.unitRef }
        : { bindingRef: batch.bindingRef, courseRef: batch.courseRef }),
      stateVersion: batch.stateVersion,
      total,
      phaseCounts,
      items: items.map(item => ({
        itemRef: item.itemRef,
        learnerRef: item.learnerRef,
        phase: item.phase,
        attemptBound: batch.assessmentKind === 'micro_3' ? item.attemptRef !== undefined : item.wholePaperChildRef !== undefined,
      })),
      expired: batch.expiresAt !== undefined && batch.expiresAt.getTime() <= this.now().getTime(),
    }
  }
}
