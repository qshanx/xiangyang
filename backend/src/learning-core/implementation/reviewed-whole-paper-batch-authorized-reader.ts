import type { ContentCatalog, TeacherAssignableScope } from '../content/public/v1'
import { LearningCoreError } from '../public/v1'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import { PaperAssessmentBatchProgressReader, type PaperAssessmentBatchProgress } from './paper-assessment-batch-progress-reader'
import type { PaperAssessmentBatchScope } from './paper-assessment-batch-store'
import type { ReviewedWholePaperAuthorizedReader } from './reviewed-whole-paper-authorized-reader'

type TeacherActor = { actorId: `teacher:${number}`, role: 'teacher' }
type ReadContext = { requestId: string, correlationId: string, occurredAt: string }
type Catalog = Pick<ContentCatalog, 'listTeacherAssignableScopes' | 'resolveTeacherPaperScope'>

/**
 * Teacher-safe batch progress: prove owner scope first, then re-prove the
 * currently authorized course and every returned learner before projection.
 */
export class ReviewedWholePaperBatchAuthorizedReader {
  constructor(
    private readonly content: Catalog,
    private readonly batches: PaperAssessmentBatchHandler,
    private readonly progress: PaperAssessmentBatchProgressReader,
    private readonly children?: Pick<ReviewedWholePaperAuthorizedReader, 'readDraftProjection'>,
  ) {}

  async read(input: { actor: TeacherActor, batchRef: string, context: ReadContext }): Promise<PaperAssessmentBatchProgress> {
    const scope = await this.batches.readScope(input.actor, input.batchRef)
    const catalog = await this.authorizeScope(scope, input.actor, input.context)
    const result = await this.progress.read(input.actor, input.batchRef)
    if (result.assessmentKind !== 'reviewed_whole_paper' || result.stateVersion !== scope.stateVersion
      || result.bindingRef !== scope.bindingRef || result.courseRef !== scope.courseRef) {
      throw new LearningCoreError('invalid_state', '整卷试卷批次进度已变化')
    }
    for (const item of result.items) {
      const resolved = await this.content.resolveTeacherPaperScope({
        actor: input.actor, classRef: scope.classRef, learnerRef: item.learnerRef, lessonRef: catalog.lessonRef, context: input.context,
      })
      if (resolved.classRef !== scope.classRef || resolved.learnerRef !== item.learnerRef || resolved.lessonRef !== catalog.lessonRef
        || resolved.teachingScopeRef !== scope.bindingRef || resolved.teachingScopeVersion !== catalog.bindingVersion) {
        throw new LearningCoreError('access_revoked', '教师整卷试卷批次授权已失效')
      }
    }
    // A final scope read keeps the full member projection behind a current
    // authorization fence, even if the catalog changed during the reads.
    const rechecked = await this.authorizeScope(scope, input.actor, input.context)
    if (rechecked.bindingVersion !== catalog.bindingVersion) throw new LearningCoreError('access_revoked', '教师整卷试卷批次授权已失效')
    if (!this.children) return result
    const items = await Promise.all(result.items.map(async item => {
      if (!item.attemptBound) return item
      const childRef = await this.childRef(input.actor, item.itemRef, input.batchRef)
      if (!childRef) return item
      const child = await this.children!.readDraftProjection({ actor: input.actor, attemptRef: childRef, context: input.context })
      return { ...item, child: { attemptRef: child.attemptRef, state: child.state, nextAction: this.nextAction(child.state) } }
    }))
    return { ...result, items }
  }

  private async childRef(actor: TeacherActor, itemRef: string, batchRef: string): Promise<string | undefined> {
    // The batch owner retains the ref; it is only released after the same
    // teacher and current scope have passed all fences above.
    const batch = await this.batches.read(actor, batchRef)
    return batch.items.find(item => item.itemRef === itemRef)?.wholePaperChildRef
  }

  private nextAction(state: import('./reviewed-whole-paper-state').ReviewedWholePaperState): 'wait' | 'retry' | 'review' | 'confirm' | 'completed' {
    if (state === 'recognition_failed') return 'retry'
    if (state === 'review_required' || state === 'grading') return 'review'
    if (state === 'ready_to_confirm') return 'confirm'
    if (state === 'confirmed') return 'completed'
    return 'wait'
  }

  private async authorizeScope(scope: PaperAssessmentBatchScope, actor: TeacherActor, context: ReadContext): Promise<TeacherAssignableScope> {
    if (scope.assessmentKind !== 'reviewed_whole_paper') {
      throw new LearningCoreError('unsupported_assessment_kind', '该批次不是整卷试卷批次')
    }
    let cursor: string | undefined
    const seen = new Set<string>()
    for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
      const catalog = await this.content.listTeacherAssignableScopes({ actor, classRef: scope.classRef, limit: 100, ...(cursor ? { cursor } : {}), context })
      const selected = catalog.items.find(item => item.bindingRef === scope.bindingRef && item.courseRef === scope.courseRef)
      if (selected) return selected
      if (!catalog.nextCursor) break
      if (catalog.nextCursor.length > 2000 || seen.has(catalog.nextCursor)) throw new LearningCoreError('dependency_unavailable', '教师整卷试卷批次范围不可用')
      seen.add(catalog.nextCursor); cursor = catalog.nextCursor
    }
    throw new LearningCoreError('access_revoked', '教师整卷试卷批次授权已失效')
  }
}
