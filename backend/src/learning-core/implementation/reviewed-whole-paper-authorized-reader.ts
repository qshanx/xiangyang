import type { LearningAccess } from '../access/public/v1'
import type { ContentCatalog, TeacherAssignableScope } from '../content/public/v1'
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
 * The only draft shape allowed to leave the private owner through the teacher
 * adapter. It preserves the normalized page text the original operator needs
 * to review, but excludes ownership, scope, asset, hash, OCR-provider and
 * immutable-private-snapshot details.
 */
export type TeacherWholePaperDraftProjection = {
  view: 'teacher_whole_paper_draft'
  attemptRef: string
  state: ReviewedWholePaperAggregate['state']
  attemptVersion: number
  activeRevision: number
  pageBlocks: Array<{
    blockRef: string
    pageNumber: number
    text: string
  }>
  items: Array<{
    itemRef: string
    ordinal: number
    state: 'active' | 'removed'
    itemVersion: number
    questionText?: string
    studentAnswer?: string
    maxPointsCenti?: number
    earnedPointsCenti?: number
    followUpDisposition?: 'no_follow_up' | 'follow_up' | 'score_only'
  }>
  summary?: {
    revision: number
    itemCount: number
    totalMaxPointsCenti: number
    totalEarnedPointsCenti: number
    followUpItemCount: number
  }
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

  async readDraftProjection(command: ReviewedWholePaperAuthorizedReadCommand): Promise<TeacherWholePaperDraftProjection> {
    return this.toDraftProjection(await this.read(command))
  }

  /**
   * Private mutation fence. It returns only the current, catalog-proven lesson
   * scope needed by the QuestionSupply owner; it is never a role HTTP DTO.
   */
  async readQuestionMatchingScope(command: ReviewedWholePaperAuthorizedReadCommand): Promise<{
    aggregate: ReviewedWholePaperAggregate
    scope: { learnerRef: `student:${number}`, classRef: `class:${number}`, courseRef: `course:${number}`, bindingRef: `course-content-binding:${string}`, lessonRef: `lesson:${number}` }
  }> {
    this.assertCommand(command)
    const stored = await this.scopes.readAttemptScope({ attemptRef: command.attemptRef, privacyOwnerRef: command.actor.actorId as `teacher:${number}` })
    if (stored.attemptRef !== command.attemptRef || stored.privacyOwnerRef !== command.actor.actorId) throw new LearningCoreError('not_found', '整卷批改不存在')
    const matching = await this.assertCurrentAuthorization(command, stored, true)
    const aggregate = await this.drafts.readDraft({ actor: command.actor, attemptRef: command.attemptRef })
    await this.assertCurrentAuthorization(command, stored, true)
    if (!matching) throw this.unavailable()
    return {
      aggregate,
      scope: {
        learnerRef: stored.learnerRef, classRef: stored.classRef, courseRef: stored.courseRef,
        bindingRef: stored.bindingRef, lessonRef: matching.lessonRef as `lesson:${number}`,
      },
    }
  }

  private toDraftProjection(aggregate: ReviewedWholePaperAggregate): TeacherWholePaperDraftProjection {
    const activeRevision = aggregate.activeRevision === 0
      ? undefined
      : aggregate.revisions.find(revision => revision.revision === aggregate.activeRevision)
    if (aggregate.activeRevision !== 0 && !activeRevision) throw this.unavailable()

    return {
      view: 'teacher_whole_paper_draft',
      attemptRef: aggregate.attemptRef,
      state: aggregate.state,
      attemptVersion: aggregate.attemptVersion,
      activeRevision: aggregate.activeRevision,
      pageBlocks: aggregate.pageBlocks.map(block => ({
        blockRef: block.blockRef,
        pageNumber: block.pageNumber,
        text: block.normalizedText,
      })),
      items: aggregate.items.map(item => ({
        itemRef: item.itemRef,
        ordinal: item.ordinal,
        state: item.state,
        itemVersion: item.itemVersion,
        ...(item.questionText === undefined ? {} : { questionText: item.questionText }),
        ...(item.studentAnswer === undefined ? {} : { studentAnswer: item.studentAnswer }),
        ...(item.maxPointsCenti === undefined ? {} : { maxPointsCenti: item.maxPointsCenti }),
        ...(item.earnedPointsCenti === undefined ? {} : { earnedPointsCenti: item.earnedPointsCenti }),
        ...(item.followUpDisposition === undefined ? {} : { followUpDisposition: item.followUpDisposition }),
      })),
      ...(activeRevision ? {
        summary: {
          revision: activeRevision.revision,
          itemCount: activeRevision.itemCount,
          totalMaxPointsCenti: activeRevision.totalMaxPointsCenti,
          totalEarnedPointsCenti: activeRevision.totalEarnedPointsCenti,
          followUpItemCount: activeRevision.followUpItemCount,
        },
      } : {}),
    }
  }

  private async assertCurrentAuthorization(
    command: ReviewedWholePaperAuthorizedReadCommand,
    scope: Awaited<ReturnType<ReviewedWholePaperAttemptScopeStore['readAttemptScope']>>,
    returnMatchingScope = false,
  ) {
    const [classes, learners] = await Promise.all([
      this.access.listAuthorizedClasses({ actor: command.actor, capability: 'teacher_class_context.read', context: command.context }),
      this.access.listAuthorizedLearners({ actor: command.actor, capability: 'teacher_task.assign', context: command.context }),
    ])
    const matchingScope = await this.findCurrentContentScope(command, scope)
    if (!classes.classes.some(item => item.classRef === scope.classRef)
      || !learners.learners.some(item => item.learnerRef === scope.learnerRef && item.assignments.some(assignment => assignment.classRef === scope.classRef))
      || !matchingScope) {
      throw new LearningCoreError('access_revoked', '整卷批改当前授权已失效')
    }
    return returnMatchingScope ? matchingScope : undefined
  }

  private async findCurrentContentScope(
    command: ReviewedWholePaperAuthorizedReadCommand,
    scope: Awaited<ReturnType<ReviewedWholePaperAttemptScopeStore['readAttemptScope']>>,
  ) {
    let cursor: string | undefined
    let total = 0
    let matched: TeacherAssignableScope | undefined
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
          if (matched) throw this.unavailable()
          const candidate = item as TeacherAssignableScope
          if (!/^lesson:[1-9]\d*$/.test(candidate.lessonRef)) throw this.unavailable()
          matched = candidate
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
