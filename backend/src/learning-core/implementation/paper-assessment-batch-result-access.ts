import { createHash } from 'node:crypto'
import type { LearningAccess } from '../access/public/v1'
import type { ContentCatalog } from '../content/public/v1'
import { LearningCoreError } from '../public/v1/errors'

type TeacherActor = { actorId: string, role: 'teacher' }
type CommandContext = { requestId: string, correlationId: string, occurredAt: string }

export type PaperAssessmentBatchResultAccessDecision = {
  readableLearnerRefs: readonly `student:${number}`[]
  decisionVersion: string
}

export interface PaperAssessmentBatchResultAccessPort {
  authorizeCurrent(input: {
    actor: TeacherActor
    classRef: `class:${number}`
    unitRef: `lesson:${number}`
    teachingScopeRef: `course-content-binding:${string}`
    learnerRefs: readonly `student:${number}`[]
    context: CommandContext
  }): Promise<PaperAssessmentBatchResultAccessDecision>
}

/**
 * Private #95 read fence. It deliberately combines the current LearningAccess
 * roster with ContentCatalog's current teacher scope; no frozen batch member
 * is treated as still readable merely because it was readable at intake.
 */
export class PaperAssessmentBatchResultAccess implements PaperAssessmentBatchResultAccessPort {
  constructor(
    private readonly learningAccess: Pick<LearningAccess, 'listAuthorizedClasses' | 'listAuthorizedLearners'>,
    private readonly content: Pick<ContentCatalog, 'listTeacherAssignableScopes'>,
  ) {}

  async authorizeCurrent(input: {
    actor: TeacherActor
    classRef: `class:${number}`
    unitRef: `lesson:${number}`
    teachingScopeRef: `course-content-binding:${string}`
    learnerRefs: readonly `student:${number}`[]
    context: CommandContext
  }): Promise<PaperAssessmentBatchResultAccessDecision> {
    this.assertInput(input)
    const [classes, scopes] = await Promise.all([
      this.learningAccess.listAuthorizedClasses({ actor: input.actor, capability: 'teacher_class_context.read', context: input.context }),
      this.content.listTeacherAssignableScopes({ actor: input.actor, classRef: input.classRef, limit: 100, context: input.context }),
    ])
    if (!classes.classes.some(item => item.classRef === input.classRef)) this.revoked()
    const matchingScopes = scopes.items.filter(item => item.lessonRef === input.unitRef && item.bindingRef === input.teachingScopeRef)
    const scope = matchingScopes[0]
    if (!scope || matchingScopes.length !== 1 || !Number.isSafeInteger(scope.bindingVersion) || scope.bindingVersion < 1) this.revoked()

    if (input.learnerRefs.length === 0) {
      return {
        readableLearnerRefs: [],
        decisionVersion: createHash('sha256').update(JSON.stringify({
          schemaVersion: 1,
          actorRef: input.actor.actorId,
          classRef: input.classRef,
          unitRef: input.unitRef,
          teachingScopeRef: input.teachingScopeRef,
          teachingScopeVersion: scope.bindingVersion,
          readableLearnerRefs: [],
        })).digest('hex'),
      }
    }
    const learners = await this.learningAccess.listAuthorizedLearners({ actor: input.actor, capability: 'teacher_task.assign', context: input.context })
    const readable = input.learnerRefs.filter(learnerRef => learners.learners.some(learner => learner.learnerRef === learnerRef
      && learner.assignments.some(assignment => assignment.classRef === input.classRef)))
    return {
      readableLearnerRefs: readable,
      decisionVersion: createHash('sha256').update(JSON.stringify({
        schemaVersion: 1,
        actorRef: input.actor.actorId,
        classRef: input.classRef,
        unitRef: input.unitRef,
        teachingScopeRef: input.teachingScopeRef,
        teachingScopeVersion: scope.bindingVersion,
        readableLearnerRefs: [...readable].sort(),
      })).digest('hex'),
    }
  }

  private assertInput(input: {
    actor: TeacherActor
    classRef: string
    unitRef: string
    teachingScopeRef: string
    learnerRefs: readonly string[]
    context: CommandContext
  }) {
    if (!input || input.actor?.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(input.actor.actorId)
      || !/^class:[1-9]\d*$/.test(input.classRef) || !/^lesson:[1-9]\d*$/.test(input.unitRef)
      || !/^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(input.teachingScopeRef)
      || input.learnerRefs.length > 60
      || new Set(input.learnerRefs).size !== input.learnerRefs.length
      || input.learnerRefs.some(ref => !/^student:[1-9]\d*$/.test(ref))
      || !input.context || typeof input.context.requestId !== 'string' || !input.context.requestId
      || typeof input.context.correlationId !== 'string' || !input.context.correlationId
      || typeof input.context.occurredAt !== 'string' || !Number.isFinite(Date.parse(input.context.occurredAt))
      || new Date(input.context.occurredAt).toISOString() !== input.context.occurredAt) {
      throw new LearningCoreError('invalid_command', '试卷批次结果授权输入无效')
    }
  }

  private revoked(): never {
    throw new LearningCoreError('access_revoked', '教师批次结果授权已撤销')
  }
}
