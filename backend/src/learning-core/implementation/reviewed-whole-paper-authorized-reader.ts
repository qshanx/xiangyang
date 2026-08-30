import type { LearningAccess } from '../access/public/v1'
import type { ContentCatalog } from '../content/public/v1'
import { LearningCoreError } from '../public/v1/errors'
import type { ReviewedWholePaperHandler, ReviewedWholePaperTeacherActor } from './reviewed-whole-paper-handler'
import type { ReviewedWholePaperAggregate, ReviewedWholePaperAttemptScopeStore } from './reviewed-whole-paper-store'

type CommandContext = { requestId: string, correlationId: string, occurredAt: string }
type TeacherAccess = Pick<LearningAccess, 'listAuthorizedClasses' | 'listAuthorizedLearners'>
type ContentScopeReader = Pick<ContentCatalog, 'listTeacherAssignableScopes'>
type DraftReader = Pick<ReviewedWholePaperHandler, 'readDraft'>

const MAX_SCOPE_PAGES = 100
const MAX_SCOPE_ITEMS = 10_000
const MAX_CURSOR_LENGTH = 2_000

export type ReviewedWholePaperAuthorizedReadCommand = {
  actor: ReviewedWholePaperTeacherActor
  attemptRef: string
  context: CommandContext
}

/**
 * Private read fence for #110. The persisted owner proves only who created the
 * attempt; current class, learner, course, and binding access is re-proven
 * both before and after the private draft aggregate is read.
 */
export class ReviewedWholePaperAuthorizedReader {
  constructor(
    private readonly scopes: ReviewedWholePaperAttemptScopeStore,
    private readonly access: TeacherAccess,
    private readonly content: ContentScopeReader,
    private readonly drafts: DraftReader,
  ) {}

  async read(command: ReviewedWholePaperAuthorizedReadCommand): Promise<ReviewedWholePaperAggregate> {
    this.assertCommand(command)
    const scope = await this.scopes.readAttemptScope({
      attemptRef: command.attemptRef,
      privacyOwnerRef: command.actor.actorId as `teacher:${number}`,
    })
    if (scope.attemptRef !== command.attemptRef || scope.privacyOwnerRef !== command.actor.actorId) {
      throw new LearningCoreError('not_found', '整卷批改不存在')
    }

    await this.assertCurrentAuthorization(command, scope)
    const aggregate = await this.drafts.readDraft({ actor: command.actor, attemptRef: command.attemptRef })
    await this.assertCurrentAuthorization(command, scope)
    return aggregate
  }

  private async assertCurrentAuthorization(
    command: ReviewedWholePaperAuthorizedReadCommand,
    scope: Awaited<ReturnType<ReviewedWholePaperAttemptScopeStore['readAttemptScope']>>,
  ) {
    const [classes, learners] = await Promise.all([
      this.access.listAuthorizedClasses({ actor: command.actor, capability: 'teacher_class_context.read', context: command.context }),
      this.access.listAuthorizedLearners({ actor: command.actor, capability: 'teacher_task.assign', context: command.context }),
    ])
    const contentAllowed = await this.hasCurrentContentScope(command, scope)
    if (!classes.classes.some(item => item.classRef === scope.classRef)
      || !learners.learners.some(item => item.learnerRef === scope.learnerRef && item.assignments.some(assignment => assignment.classRef === scope.classRef))
      || !contentAllowed) {
      throw new LearningCoreError('access_revoked', '整卷批改当前授权已失效')
    }
  }

  private async hasCurrentContentScope(
    command: ReviewedWholePaperAuthorizedReadCommand,
    scope: Awaited<ReturnType<ReviewedWholePaperAttemptScopeStore['readAttemptScope']>>,
  ) {
    let cursor: string | undefined
    let total = 0
    let matched = false
    const seenCursors = new Set<string>()
    for (let pageNumber = 0; pageNumber < MAX_SCOPE_PAGES; pageNumber += 1) {
      const page = await this.content.listTeacherAssignableScopes({
        actor: command.actor,
        classRef: scope.classRef,
        limit: 100,
        ...(cursor ? { cursor } : {}),
        context: command.context,
      })
      if (!page || typeof page !== 'object' || Array.isArray(page) || !Array.isArray(page.items) || page.items.length > 100) {
        throw this.unavailable()
      }
      total += page.items.length
      if (total > MAX_SCOPE_ITEMS) throw this.unavailable()
      for (const item of page.items) {
        if (!item || typeof item !== 'object' || Array.isArray(item)
          || typeof (item as { courseRef?: unknown }).courseRef !== 'string'
          || typeof (item as { bindingRef?: unknown }).bindingRef !== 'string') {
          throw this.unavailable()
        }
        if ((item as { courseRef: string }).courseRef === scope.courseRef
          && (item as { bindingRef: string }).bindingRef === scope.bindingRef) {
          matched = true
        }
      }
      const nextCursor = (page as { nextCursor?: unknown }).nextCursor
      if (nextCursor === undefined) return matched
      if (typeof nextCursor !== 'string' || nextCursor.length === 0 || nextCursor.length > MAX_CURSOR_LENGTH
        || nextCursor !== nextCursor.trim() || seenCursors.has(nextCursor)) {
        throw this.unavailable()
      }
      seenCursors.add(nextCursor)
      cursor = nextCursor
    }
    throw this.unavailable()
  }

  private assertCommand(command: ReviewedWholePaperAuthorizedReadCommand) {
    if (!command || command.actor?.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(command.actor.actorId)
      || !/^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(command.attemptRef)
      || !command.context || typeof command.context.requestId !== 'string' || !command.context.requestId || command.context.requestId.length > 160
      || typeof command.context.correlationId !== 'string' || !command.context.correlationId || command.context.correlationId.length > 160
      || typeof command.context.occurredAt !== 'string' || !Number.isFinite(Date.parse(command.context.occurredAt))
      || new Date(command.context.occurredAt).toISOString() !== command.context.occurredAt) {
      throw new LearningCoreError('invalid_command', '整卷批改授权读取输入无效')
    }
  }

  private unavailable() {
    return new LearningCoreError('dependency_unavailable', '整卷批改当前授权范围不可用')
  }
}
