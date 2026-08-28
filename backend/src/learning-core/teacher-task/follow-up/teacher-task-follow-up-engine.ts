import { LearningCoreError } from '../../public/v1/errors'

export type TeacherTaskFollowUpStep = 'awaiting_assessment' | 'awaiting_teachback' | 'awaiting_retest' | 'finished'
export type TeacherTaskFollowUpEffect = 'pending' | 'in_progress' | 'needs_reinforcement' | 'verified_effective' | 'incomplete_follow_up' | 'temporarily_unavailable' | 'not_measurable' | 'not_applicable'
export type TeacherTaskFollowUpAdvance =
  | { type: 'assessment'; targetRef: string; knowledgePointRef: string; expectedStateVersion: number; total: number; correct: number; occurredAt: string }
  | { type: 'retest'; targetRef: string; knowledgePointRef: string; expectedStateVersion: number; total: number; correct: number; occurredAt: string }
  | { type: 'teachback'; targetRef: string; knowledgePointRef: string; expectedStateVersion: number; passed: boolean; occurredAt: string }
  | { type: 'restart'; targetRef: string; knowledgePointRef: string; expectedStateVersion: number; occurredAt: string }
  | { type: 'dependency_unavailable'; targetRef: string; knowledgePointRef: string; expectedStateVersion: number; occurredAt: string }
  | { type: 'dependency_resumed'; targetRef: string; knowledgePointRef: string; expectedStateVersion: number; occurredAt: string }

export type TeacherTaskFollowUpItem = {
  targetRef: string
  knowledgePointRef: string
  attemptRef: string
  cycleRef: string
  attemptNumber: number
  stateVersion: number
  step: TeacherTaskFollowUpStep
  effect: TeacherTaskFollowUpEffect
  retestWindow: { startsAt: string; endsAt: string } | null
}

export interface TeacherTaskFollowUpStore {
  get(targetRef: string, knowledgePointRef: string): TeacherTaskFollowUpItem | undefined
  put(item: TeacherTaskFollowUpItem): void
  list(targetRef: string): TeacherTaskFollowUpItem[]
  nextRef(kind: 'cycle' | 'attempt'): string
}

export class TeacherTaskFollowUpEngine {
  constructor(private readonly store: TeacherTaskFollowUpStore) {}

  start(input: { targetRef: string; knowledgePointRefs: string[]; completedAt: string }) {
    validRef(input.targetRef, 'teacher-task-target'); const completedAt = time(input.completedAt)
    if (!Array.isArray(input.knowledgePointRefs) || !input.knowledgePointRefs.length || new Set(input.knowledgePointRefs).size !== input.knowledgePointRefs.length) invalid()
    for (const knowledgePointRef of input.knowledgePointRefs) {
      validRef(knowledgePointRef, 'knowledge-point')
      if (this.store.get(input.targetRef, knowledgePointRef)) continue
      this.store.put(this.newAttempt(input.targetRef, knowledgePointRef, 1))
    }
    return this.store.list(input.targetRef)
  }

  advance(command: TeacherTaskFollowUpAdvance): TeacherTaskFollowUpItem {
    this.command(command)
    const current = this.store.get(command.targetRef, command.knowledgePointRef)
    if (!current) throw new LearningCoreError('not_found', 'Teacher task follow-up is unavailable')
    if (current.stateVersion !== command.expectedStateVersion) throw new LearningCoreError('invalid_state', 'Teacher task follow-up state has changed')
    if (command.type === 'restart') return this.restart(current)
    if (command.type === 'dependency_unavailable') return this.unavailable(current)
    if (command.type === 'dependency_resumed') return this.resumed(current)
    if (current.effect === 'temporarily_unavailable') throw new LearningCoreError('invalid_state', 'Teacher task follow-up dependency is unavailable')
    if (current.step === 'finished') throw new LearningCoreError('invalid_state', 'Teacher task follow-up attempt is terminal')
    if (command.type === 'assessment') return this.assessment(current, command)
    if (command.type === 'teachback') return this.teachback(current, command)
    return this.retest(current, command)
  }

  aggregate(targetRef: string): TeacherTaskFollowUpEffect {
    validRef(targetRef, 'teacher-task-target')
    const items = this.store.list(targetRef)
    if (!items.length) return 'not_measurable'
    const precedence: TeacherTaskFollowUpEffect[] = ['temporarily_unavailable', 'needs_reinforcement', 'incomplete_follow_up', 'in_progress', 'pending', 'verified_effective', 'not_applicable', 'not_measurable']
    return precedence.find(effect => items.some(item => item.effect === effect)) ?? 'not_measurable'
  }

  private assessment(current: TeacherTaskFollowUpItem, command: Extract<TeacherTaskFollowUpAdvance, { type: 'assessment' }>) {
    if (current.step !== 'awaiting_assessment' || command.total !== 3 || !Number.isSafeInteger(command.correct) || command.correct < 0 || command.correct > 3) throw new LearningCoreError('invalid_state', 'Teacher task assessment is invalid')
    return this.save({ ...current, stateVersion: current.stateVersion + 1, step: command.correct === 3 ? 'awaiting_teachback' : 'finished', effect: command.correct === 3 ? 'in_progress' : 'needs_reinforcement' })
  }

  private teachback(current: TeacherTaskFollowUpItem, command: Extract<TeacherTaskFollowUpAdvance, { type: 'teachback' }>) {
    if (current.step !== 'awaiting_teachback') throw new LearningCoreError('invalid_state', 'Teacher task teachback is unavailable')
    const at = time(command.occurredAt)
    return this.save({ ...current, stateVersion: current.stateVersion + 1, step: command.passed ? 'awaiting_retest' : 'finished', effect: command.passed ? 'in_progress' : 'needs_reinforcement', retestWindow: command.passed ? { startsAt: new Date(at.getTime() + 3 * DAY).toISOString(), endsAt: new Date(at.getTime() + 7 * DAY).toISOString() } : null })
  }

  private retest(current: TeacherTaskFollowUpItem, command: Extract<TeacherTaskFollowUpAdvance, { type: 'retest' }>) {
    if (current.step !== 'awaiting_retest' || command.total !== 3 || !Number.isSafeInteger(command.correct) || command.correct < 0 || command.correct > 3 || !current.retestWindow) throw new LearningCoreError('invalid_state', 'Teacher task retest is unavailable')
    const at = time(command.occurredAt); const start = Date.parse(current.retestWindow.startsAt); const end = Date.parse(current.retestWindow.endsAt)
    if (at.getTime() < start) throw new LearningCoreError('invalid_state', 'Teacher task retest is not due')
    if (at.getTime() > end) return this.save({ ...current, stateVersion: current.stateVersion + 1, step: 'finished', effect: 'incomplete_follow_up' })
    return this.save({ ...current, stateVersion: current.stateVersion + 1, step: 'finished', effect: command.correct === 3 ? 'verified_effective' : 'needs_reinforcement' })
  }

  private restart(current: TeacherTaskFollowUpItem) {
    if (!['needs_reinforcement', 'incomplete_follow_up'].includes(current.effect) || current.step !== 'finished') throw new LearningCoreError('invalid_state', 'Teacher task follow-up cannot restart')
    const next = this.newAttempt(current.targetRef, current.knowledgePointRef, current.attemptNumber + 1)
    this.store.put(next)
    return next
  }

  private unavailable(current: TeacherTaskFollowUpItem) {
    if (current.step === 'finished' || current.effect === 'temporarily_unavailable') throw new LearningCoreError('invalid_state', 'Teacher task follow-up dependency cannot change')
    return this.save({ ...current, stateVersion: current.stateVersion + 1, effect: 'temporarily_unavailable' })
  }

  private resumed(current: TeacherTaskFollowUpItem) {
    if (current.effect !== 'temporarily_unavailable') throw new LearningCoreError('invalid_state', 'Teacher task follow-up dependency is not paused')
    return this.save({ ...current, stateVersion: current.stateVersion + 1, effect: 'in_progress' })
  }

  private newAttempt(targetRef: string, knowledgePointRef: string, attemptNumber: number): TeacherTaskFollowUpItem {
    return { targetRef, knowledgePointRef, attemptRef: this.store.nextRef('attempt'), cycleRef: this.store.nextRef('cycle'), attemptNumber, stateVersion: 1, step: 'awaiting_assessment', effect: 'in_progress', retestWindow: null }
  }
  private save(item: TeacherTaskFollowUpItem) { this.store.put(item); return item }
  private command(command: TeacherTaskFollowUpAdvance) {
    validRef(command?.targetRef, 'teacher-task-target'); validRef(command?.knowledgePointRef, 'knowledge-point')
    if (!Number.isSafeInteger(command?.expectedStateVersion) || command.expectedStateVersion < 1) invalid()
    time(command.occurredAt)
  }
}

const DAY = 24 * 60 * 60 * 1000
function time(value: unknown) { if (typeof value !== 'string' || new Date(value).toISOString() !== value) invalid(); return new Date(value) }
function validRef(value: unknown, prefix: string) { if (typeof value !== 'string' || !new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)) invalid() }
function invalid(): never { throw new LearningCoreError('invalid_command', 'Teacher task follow-up command is invalid') }
