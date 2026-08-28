import type {
  TeacherTaskFollowUpLifecycleEvent,
  TeacherTaskTargetCompletedEvent,
} from '../../events/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import {
  type TeacherTaskFollowUpAdvance,
  type TeacherTaskFollowUpEffect,
  type TeacherTaskFollowUpEngine,
  type TeacherTaskFollowUpItem,
} from './teacher-task-follow-up-engine'

/**
 * Translates the already-authorized target-completion lifecycle event into the
 * follow-up engine's per knowledge-point cycles. It deliberately contains no
 * evidence, question, or content body: those remain owned by their sources.
 */
export class TeacherTaskFollowUpEventsBridge {
  private readonly consumedEventIds = new Set<string>()
  private readonly announcedCycleRefs = new Set<string>()

  constructor(private readonly engine: TeacherTaskFollowUpEngine) {}

  consume(event: TeacherTaskTargetCompletedEvent): TeacherTaskFollowUpLifecycleEvent[] {
    this.validCompletion(event)
    if (this.consumedEventIds.has(event.eventId)) return []

    const items = this.engine.start({
      targetRef: event.payload.teacherTaskTargetRef,
      knowledgePointRefs: event.payload.knowledgePointTargets.map(target => target.knowledgePointRef),
      completedAt: event.occurredAt,
    })
    this.consumedEventIds.add(event.eventId)
    return items
      .filter(item => !this.announcedCycleRefs.has(item.cycleRef))
      .map(item => {
        this.announcedCycleRefs.add(item.cycleRef)
        return this.lifecycle(item, 'attempt_started', event.occurredAt, event.correlationId, event.eventId)
      })
  }

  advance(
    command: TeacherTaskFollowUpAdvance,
    context: { correlationId: string; causationId?: string },
  ): TeacherTaskFollowUpLifecycleEvent {
    const item = this.engine.advance(command)
    return this.lifecycle(item, transition(command.type, item), command.occurredAt, context.correlationId, context.causationId)
  }

  private lifecycle(
    item: TeacherTaskFollowUpItem,
    eventTransition: TeacherTaskFollowUpLifecycleEvent['payload']['transition'],
    occurredAt: string,
    correlationId: string,
    causationId?: string,
  ): TeacherTaskFollowUpLifecycleEvent {
    return {
      eventId: `teacher-task-follow-up-lifecycle:${item.cycleRef}:${item.stateVersion}`,
      eventType: 'teacher-task-follow-up.lifecycle.v1',
      aggregateRef: item.cycleRef,
      stateVersion: item.stateVersion,
      correlationId,
      ...(causationId ? { causationId } : {}),
      occurredAt,
      payload: {
        schemaVersion: 1,
        teacherTaskTargetRef: item.targetRef,
        knowledgePointRef: item.knowledgePointRef,
        attemptRef: item.attemptRef,
        cycleRef: item.cycleRef,
        attemptNumber: item.attemptNumber,
        transition: eventTransition,
        step: item.step,
        verdict: lifecycleVerdict(item.effect),
      },
    }
  }

  private validCompletion(event: TeacherTaskTargetCompletedEvent) {
    const payload = event?.payload
    if (
      event?.eventType !== 'teacher-task-target.completed.v1'
      || payload?.schemaVersion !== 1
      || event.aggregateRef !== payload.teacherTaskTargetRef
      || !stableRef(event.eventId)
      || !stableRef(event.correlationId)
      || !isoTime(event.occurredAt)
      || !ref(payload.teacherTaskTargetRef, 'teacher-task-target')
      || !ref(payload.dailyTaskRef, 'daily-task')
      || !ref(payload.publicationRef, 'teacher-task-publication')
      || !Array.isArray(payload.knowledgePointTargets)
      || !payload.knowledgePointTargets.length
      || new Set(payload.knowledgePointTargets.map(target => target?.knowledgePointRef)).size !== payload.knowledgePointTargets.length
      || payload.knowledgePointTargets.some(target => !ref(target?.knowledgePointRef, 'knowledge-point'))
    ) throw new LearningCoreError('invalid_command', 'Teacher task target completion event is invalid')
  }
}

function transition(type: TeacherTaskFollowUpAdvance['type'], item: TeacherTaskFollowUpItem): TeacherTaskFollowUpLifecycleEvent['payload']['transition'] {
  if (type === 'restart') return 'attempt_started'
  if (type === 'dependency_unavailable') return 'dependency_exhausted'
  if (type === 'dependency_resumed') return 'dependency_retry_resumed'
  return item.step === 'finished' ? 'attempt_finished' : 'step_changed'
}

function lifecycleVerdict(effect: TeacherTaskFollowUpEffect): TeacherTaskFollowUpLifecycleEvent['payload']['verdict'] {
  if (effect === 'not_measurable' || effect === 'not_applicable') throw new LearningCoreError('invalid_state', 'Teacher task follow-up lifecycle verdict is invalid')
  return effect
}

function stableRef(value: unknown) { return typeof value === 'string' && value.length > 0 && value.length <= 200 }
function ref(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
function isoTime(value: unknown) { return typeof value === 'string' && new Date(value).toISOString() === value }
