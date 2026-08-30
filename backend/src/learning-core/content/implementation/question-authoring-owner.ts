import { LearningCoreError } from '../../public/v1/errors'
import type { QuestionReviewOwner } from './question-review-owner'
import type { QuestionAuthoringScopeGuard, QuestionContentAuthoringScopeCommand, QuestionPlacementScopeCommand } from './question-authoring-scope'
import { validateContentScope, validatePlacementScope } from './question-authoring-scope'

/**
 * The sole future authoring owner composes legacy admin review with the new
 * teacher capability fence. No state is advanced until the scope guard passes.
 */
export class QuestionAuthoringOwner implements QuestionReviewOwner {
  constructor(private readonly reviews: QuestionReviewOwner, private readonly scopes: QuestionAuthoringScopeGuard) {}

  review(command: Parameters<QuestionReviewOwner['review']>[0]) { return this.reviews.review(command) }

  async authorizeContentPublish(command: QuestionContentAuthoringScopeCommand) {
    validateContentScope(command)
    const scope = await this.scopes.authorizeContentScope(command)
    if (scope.teacherRef !== command.actor.actorId || scope.classRef !== command.classRef || scope.bindingRef !== command.bindingRef
      || scope.courseRef !== command.courseRef) {
      throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化')
    }
    return scope
  }
  async authorizePlacement(command: QuestionPlacementScopeCommand) { validatePlacementScope(command); const scope = await this.scopes.authorizePlacementScope(command); if (scope.teacherRef !== command.actor.actorId || scope.classRef !== command.classRef || scope.bindingRef !== command.bindingRef || scope.courseRef !== command.courseRef || scope.lessonRef !== command.lessonRef || scope.primaryKnowledgePointRef !== command.primaryKnowledgePointRef) throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化'); return scope }
}
