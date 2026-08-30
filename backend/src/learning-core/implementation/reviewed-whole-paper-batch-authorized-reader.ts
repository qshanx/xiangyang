import type { ContentCatalog, TeacherAssignableScope } from '../content/public/v1'
import { LearningCoreError } from '../public/v1'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import { PaperAssessmentBatchProgressReader, type PaperAssessmentBatchProgress } from './paper-assessment-batch-progress-reader'
import type { PaperAssessmentBatchScope } from './paper-assessment-batch-store'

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
    return result
  }

  private async authorizeScope(scope: PaperAssessmentBatchScope, actor: TeacherActor, context: ReadContext): Promise<TeacherAssignableScope> {
    if (scope.assessmentKind !== 'reviewed_whole_paper') {
      throw new LearningCoreError('unsupported_assessment_kind', '该批次不是整卷试卷批次')
    }
    const catalog = await this.content.listTeacherAssignableScopes({ actor, classRef: scope.classRef, limit: 100, context })
    const selected = catalog.items.find(item => item.bindingRef === scope.bindingRef && item.courseRef === scope.courseRef)
    if (!selected) throw new LearningCoreError('access_revoked', '教师整卷试卷批次授权已失效')
    return selected
  }
}
