import type { ContentCatalog } from '../content/public/v1'
import { LearningCoreError } from '../public/v1/errors'
import type { PaperIntakeAssetOwner } from '../learning-asset/paper-intake-asset-owner'
import type { ReviewedWholePaperHandler } from './reviewed-whole-paper-handler'

type TeacherActor = { actorId: string, role: 'teacher' }
type CommandContext = { requestId: string, correlationId: string, occurredAt: string }
type ContentScopeReader = Pick<ContentCatalog, 'resolveTeacherPaperScope' | 'listTeacherAssignableScopes'>
type AttemptCreator = Pick<ReviewedWholePaperHandler, 'createAttempt'>
type IntakeAssetOwner = Pick<PaperIntakeAssetOwner, 'admitReviewedWholePaperIntake' | 'revokeReviewedWholePaperIntake'>

/**
 * This is trusted backend composition, not a role HTTP DTO. The upstream
 * intake/orchestrator generates attemptRef and preserves it for retries.
 */
export type ReviewedWholePaperIntakeCommand = {
  actor: TeacherActor
  attemptRef: string
  learnerRef: string
  classRef: string
  courseRef: string
  lessonRef: string
  bindingRef: string
  assetRef: string
  assetContentHash: string
  context: CommandContext
}

type ValidatedReviewedWholePaperIntakeCommand = ReviewedWholePaperIntakeCommand & {
  learnerRef: `student:${number}`
  classRef: `class:${number}`
  courseRef: `course:${number}`
  bindingRef: `course-content-binding:${string}`
}

/** Private receipt: it deliberately contains no asset path, bytes, or OCR state. */
export type ReviewedWholePaperIntakeReceipt = {
  attemptRef: string
  assetRef: string
  replayed: boolean
}

/**
 * Coordinates only trusted owners. LearningAccess remains inside ContentCatalog;
 * this module never reaches into relation or content tables directly.
 */
export class ReviewedWholePaperIntake {
  constructor(
    private readonly content: ContentScopeReader,
    private readonly assets: IntakeAssetOwner,
    private readonly attempts: AttemptCreator,
  ) {}

  async admit(command: ReviewedWholePaperIntakeCommand): Promise<ReviewedWholePaperIntakeReceipt> {
    this.assertCommand(command)
    const resolved = await this.content.resolveTeacherPaperScope({
      actor: command.actor,
      classRef: command.classRef,
      learnerRef: command.learnerRef,
      lessonRef: command.lessonRef,
      context: command.context,
    })
    if (resolved.classRef !== command.classRef || resolved.learnerRef !== command.learnerRef
      || resolved.lessonRef !== command.lessonRef || resolved.teachingScopeRef !== command.bindingRef) {
      throw this.invalidState()
    }

    // ResolveTeacherPaperScope authorizes learner/class/lesson. The catalogue
    // page additionally binds the requested course and immutable binding version.
    const catalog = await this.content.listTeacherAssignableScopes({
      actor: command.actor,
      classRef: command.classRef,
      limit: 100,
      context: command.context,
    })
    const scope = catalog.items.find(item => item.lessonRef === command.lessonRef
      && item.courseRef === command.courseRef && item.bindingRef === command.bindingRef)
    if (!scope || scope.bindingVersion !== resolved.teachingScopeVersion) throw this.invalidState()

    const admission = await this.assets.admitReviewedWholePaperIntake({
      actor: command.actor,
      learnerRef: command.learnerRef,
      attemptRef: command.attemptRef,
      assetRef: command.assetRef,
      expectedContentHash: command.assetContentHash,
      context: command.context,
    })
    try {
      const created = await this.attempts.createAttempt({
        actor: command.actor,
        attemptRef: command.attemptRef,
        learnerRef: command.learnerRef,
        classRef: command.classRef,
        bindingRef: command.bindingRef,
        courseRef: command.courseRef,
        assetRef: admission.assetRef,
        assetContentHash: command.assetContentHash,
      })
      return { attemptRef: created.attempt.attemptRef, assetRef: admission.assetRef, replayed: created.replayed }
    } catch (error) {
      // A replayed usage may predate this command. Never revoke it on a later
      // failure: only this command's newly-created admission can be compensated.
      if (!admission.replayed) {
        await this.assets.revokeReviewedWholePaperIntake({
          actor: command.actor,
          learnerRef: command.learnerRef,
          attemptRef: command.attemptRef,
          reason: 'reviewed_whole_paper_attempt_create_failed',
          context: command.context,
        })
      }
      throw error
    }
  }

  /** Resolve and prove the selected class/course/binding before bytes are staged. */
  async resolveUploadScope(input: {
    actor: TeacherActor
    learnerRef: string
    classRef: string
    courseRef: string
    bindingRef: string
    context: CommandContext
  }): Promise<{ learnerRef: `student:${number}`, classRef: `class:${number}`, courseRef: `course:${number}`, bindingRef: `course-content-binding:${string}`, lessonRef: `lesson:${number}` }> {
    if (!input || input.actor?.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(input.actor.actorId)
      || !/^student:[1-9]\d*$/.test(input.learnerRef) || !/^class:[1-9]\d*$/.test(input.classRef)
      || !/^course:[1-9]\d*$/.test(input.courseRef) || !/^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(input.bindingRef)
      || !this.trace(input.context)) throw new LearningCoreError('invalid_command', '整卷批改上传范围无效')
    const page = await this.content.listTeacherAssignableScopes({ actor: input.actor, classRef: input.classRef, limit: 100, context: input.context })
    const target = page.items.find(item => item.courseRef === input.courseRef && item.bindingRef === input.bindingRef)
    if (!target || !/^lesson:[1-9]\d*$/.test(target.lessonRef)) throw this.invalidState()
    const resolved = await this.content.resolveTeacherPaperScope({ actor: input.actor, classRef: input.classRef, learnerRef: input.learnerRef, lessonRef: target.lessonRef, context: input.context })
    if (resolved.classRef !== input.classRef || resolved.learnerRef !== input.learnerRef || resolved.teachingScopeRef !== input.bindingRef || resolved.teachingScopeVersion !== target.bindingVersion) throw this.invalidState()
    return {
      learnerRef: input.learnerRef as `student:${number}`,
      classRef: input.classRef as `class:${number}`,
      courseRef: input.courseRef as `course:${number}`,
      bindingRef: input.bindingRef as `course-content-binding:${string}`,
      lessonRef: target.lessonRef as `lesson:${number}`,
    }
  }

  private assertCommand(value: ReviewedWholePaperIntakeCommand): asserts value is ValidatedReviewedWholePaperIntakeCommand {
    if (!value || value.actor?.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(value.actor.actorId)
      || !/^reviewed-whole-paper:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.attemptRef)
      || !/^student:[1-9]\d*$/.test(value.learnerRef) || !/^class:[1-9]\d*$/.test(value.classRef)
      || !/^course:[1-9]\d*$/.test(value.courseRef) || !/^lesson:[1-9]\d*$/.test(value.lessonRef)
      || !/^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.bindingRef)
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.assetRef)
      || !/^[a-f0-9]{64}$/.test(value.assetContentHash) || !this.trace(value.context)) {
      throw new LearningCoreError('invalid_command', '整卷批改 intake 命令无效')
    }
  }

  private trace(value: CommandContext) {
    return !!value && typeof value.requestId === 'string' && value.requestId.length > 0 && value.requestId.length <= 160
      && typeof value.correlationId === 'string' && value.correlationId.length > 0 && value.correlationId.length <= 160
      && typeof value.occurredAt === 'string' && Number.isFinite(Date.parse(value.occurredAt))
      && new Date(value.occurredAt).toISOString() === value.occurredAt
  }

  private invalidState() {
    return new LearningCoreError('invalid_state', '整卷批改 intake 范围已失效')
  }
}
