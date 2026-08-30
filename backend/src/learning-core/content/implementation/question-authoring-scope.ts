import { LearningCoreError } from '../../public/v1/errors'

export type QuestionContentAuthoringScopeCommand = {
  actor: { actorId: string; role: 'teacher' }
  classRef: string
  bindingRef: string
  courseRef: string
  permission?: 'question:view' | 'question:create' | 'question:edit'
}
export type QuestionPlacementScopeCommand = QuestionContentAuthoringScopeCommand & { lessonRef: string; primaryKnowledgePointRef: string }

export type AuthorizedQuestionContentScope = {
  teacherRef: string
  classRef: string
  bindingRef: string
  courseRef: string
}
export type AuthorizedQuestionPlacementScope = AuthorizedQuestionContentScope & { lessonRef: string; primaryKnowledgePointRef: string }

/** ContentCatalog-private write guard; its Prisma lock implementation follows in the next slice. */
export interface QuestionAuthoringScopeGuard {
  authorizeContentScope(command: QuestionContentAuthoringScopeCommand): Promise<AuthorizedQuestionContentScope>
  authorizePlacementScope(command: QuestionPlacementScopeCommand): Promise<AuthorizedQuestionPlacementScope>
}

/** Never treats the read-only teacher scope projection as a write capability. */
export class RejectingQuestionAuthoringScopeGuard implements QuestionAuthoringScopeGuard {
  async authorizeContentScope(_command: QuestionContentAuthoringScopeCommand): Promise<AuthorizedQuestionContentScope> {
    throw new LearningCoreError('dependency_unavailable', '教师题目发布授权暂不可用')
  }
  async authorizePlacementScope(_command: QuestionPlacementScopeCommand): Promise<AuthorizedQuestionPlacementScope> { throw new LearningCoreError('dependency_unavailable', '教师题目发布授权暂不可用') }
}

export function validateContentScope(command: QuestionContentAuthoringScopeCommand) {
  if (command?.actor?.role !== 'teacher' || !ref(command.actor.actorId, 'teacher') || !ref(command.classRef, 'class')
    || !binding(command.bindingRef) || !ref(command.courseRef, 'course')
    || (command.permission !== undefined && !['question:view', 'question:create', 'question:edit'].includes(command.permission))) {
    throw new LearningCoreError('invalid_command', '教师题目发布授权上下文无效')
  }
}
export function validatePlacementScope(command: QuestionPlacementScopeCommand) { validateContentScope(command); if (!ref(command.lessonRef, 'lesson') || !ref(command.primaryKnowledgePointRef, 'knowledge-point')) throw new LearningCoreError('invalid_command', '教师题目发布授权上下文无效') }

function ref(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
function binding(value: unknown) { return typeof value === 'string' && /^course-content-binding:[0-9a-f-]{36}$/i.test(value) }
