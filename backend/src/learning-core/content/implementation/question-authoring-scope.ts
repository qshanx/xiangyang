import { LearningCoreError } from '../../public/v1/errors'

export type QuestionAuthoringScopeCommand = {
  actor: { actorId: string; role: 'teacher' }
  classRef: string
  bindingRef: string
  courseRef: string
  lessonRef: string
  primaryKnowledgePointRef: string
}

export type AuthorizedQuestionAuthoringScope = {
  teacherRef: string
  classRef: string
  bindingRef: string
  courseRef: string
  lessonRef: string
  primaryKnowledgePointRef: string
}

/** ContentCatalog-private write guard; its Prisma lock implementation follows in the next slice. */
export interface QuestionAuthoringScopeGuard {
  authorizeQuestionAuthoringScope(command: QuestionAuthoringScopeCommand): Promise<AuthorizedQuestionAuthoringScope>
}

/** Never treats the read-only teacher scope projection as a write capability. */
export class RejectingQuestionAuthoringScopeGuard implements QuestionAuthoringScopeGuard {
  async authorizeQuestionAuthoringScope(_command: QuestionAuthoringScopeCommand): Promise<AuthorizedQuestionAuthoringScope> {
    throw new LearningCoreError('dependency_unavailable', '教师题目发布授权暂不可用')
  }
}

export function validateQuestionAuthoringScope(command: QuestionAuthoringScopeCommand) {
  if (command?.actor?.role !== 'teacher' || !ref(command.actor.actorId, 'teacher') || !ref(command.classRef, 'class')
    || !binding(command.bindingRef) || !ref(command.courseRef, 'course') || !ref(command.lessonRef, 'lesson')
    || !ref(command.primaryKnowledgePointRef, 'knowledge-point')) {
    throw new LearningCoreError('invalid_command', '教师题目发布授权上下文无效')
  }
}

function ref(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
function binding(value: unknown) { return typeof value === 'string' && /^course-content-binding:[0-9a-f-]{36}$/i.test(value) }
