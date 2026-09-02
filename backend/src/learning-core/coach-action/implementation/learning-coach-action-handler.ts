import { LearningCoreError } from '../../public/v1'
import type { ActorContext, CommandContext } from '../../public/v1'
import type { LearningCoachAction as LearningCoachActionApi, LearningCoachTodayAction as LearningCoachTodayActionApi } from '../public/v1'

type StoredRound = {
  roundRef: string
  learnerRef: string
  state: 'active' | 'paused' | 'completed'
  lessonRef: string | null
}

type StoredReflection = {
  reflectionRef: string
  roundRef: string
  learnerRef: string
  answers: { learned: string; uncertain: string }
  completedAt: string
}

type StoredAction = {
  actionRef: string
  roundRef: string
  learnerRef: string
  title: string
  description: string
  scheduleStartLocalDate: string
  timezone: string
  completedAt: string | null
}

export type LearningCoachTodayAction = LearningCoachTodayActionApi

export type LearningCoachActionCreation = {
  reflection: { reflectionRef: string; status: 'completed' }
  action: LearningCoachTodayAction
}

export interface LearningCoachActionStore {
  readRound(input: { learnerRef: string; roundRef: string }): Promise<StoredRound | null>
  readActionByRound(input: { learnerRef: string; roundRef: string }): Promise<{ reflection: StoredReflection; action: StoredAction } | null>
  createReflectionAndAction(input: { reflection: StoredReflection; action: StoredAction }): Promise<{ reflection: StoredReflection; action: StoredAction }>
  readLatestOpenAction(learnerRef: string): Promise<StoredAction | null>
  completeAction(input: { learnerRef: string; actionRef: string; completedAt: string }): Promise<StoredAction | null>
}

export class LearningCoachActionHandler implements LearningCoachActionApi {
  constructor(private readonly store: LearningCoachActionStore) {}

  async submitReflection(input: {
    actor: ActorContext
    context: CommandContext
    roundRef: string
    answers: { learned: string; uncertain: string }
  }): Promise<LearningCoachActionCreation> {
    const learnerRef = this.requireStudent(input.actor)
    this.assertContext(input.context)
    this.assertRoundRef(input.roundRef)
    const answers = this.answers(input.answers)
    const round = await this.store.readRound({ learnerRef, roundRef: input.roundRef })
    if (!round) throw new LearningCoreError('not_found', '学习轮次不存在')
    if (round.state !== 'completed' || !round.lessonRef) {
      throw new LearningCoreError('invalid_state', '完成本节学习后才能填写反思卡')
    }
    const existing = await this.store.readActionByRound({ learnerRef, roundRef: input.roundRef })
    if (existing) return this.toCreation(existing, input.context.occurredAt)

    const started = localDate(input.context.occurredAt, 'Asia/Shanghai')
    const created = await this.store.createReflectionAndAction({
      reflection: {
        reflectionRef: `reflection-card:${numericSuffix(input.roundRef)}`,
        roundRef: input.roundRef,
        learnerRef,
        answers,
        completedAt: input.context.occurredAt,
      },
      action: {
        actionRef: `action-card:${numericSuffix(input.roundRef)}`,
        roundRef: input.roundRef,
        learnerRef,
        title: '用自己的话复述本节的核心方法',
        description: '不看教材，用 2—3 句话说明本节最关键的概念、条件和步骤。',
        scheduleStartLocalDate: started,
        timezone: 'Asia/Shanghai',
        completedAt: null,
      },
    })
    return this.toCreation(created, input.context.occurredAt)
  }

  async readTodayAction(input: { learnerRef: string; occurredAt: string }): Promise<LearningCoachTodayAction | null> {
    if (!/^student:[1-9]\d*$/.test(input.learnerRef) || !isUtc(input.occurredAt)) {
      throw new LearningCoreError('invalid_command', '学习行动读取参数无效')
    }
    const action = await this.store.readLatestOpenAction(input.learnerRef)
    return action ? this.toToday(action, input.occurredAt) : null
  }

  async completeAction(input: { actor: ActorContext; context: CommandContext; actionRef: string }): Promise<{ actionRef: string; status: 'completed'; completedAt: string }> {
    const learnerRef = this.requireStudent(input.actor)
    this.assertContext(input.context)
    if (!/^action-card:[1-9]\d*$/.test(input.actionRef)) {
      throw new LearningCoreError('invalid_command', '学习行动引用无效')
    }
    const action = await this.store.completeAction({ learnerRef, actionRef: input.actionRef, completedAt: input.context.occurredAt })
    if (!action) throw new LearningCoreError('not_found', '学习行动不存在')
    return { actionRef: action.actionRef, status: 'completed', completedAt: action.completedAt! }
  }

  private toCreation(value: { reflection: StoredReflection; action: StoredAction }, occurredAt: string): LearningCoachActionCreation {
    return { reflection: { reflectionRef: value.reflection.reflectionRef, status: 'completed' }, action: this.toToday(value.action, occurredAt) }
  }

  private toToday(action: StoredAction, occurredAt: string): LearningCoachTodayAction {
    const today = localDate(occurredAt, action.timezone)
    const missedStreak = Math.max(0, dayDistance(action.scheduleStartLocalDate, today))
    return {
      actionRef: action.actionRef,
      title: action.title,
      description: action.description,
      status: 'needs_execution',
      scheduledForLocalDate: action.scheduleStartLocalDate,
      missedStreak,
      reminder: missedStreak >= 3 ? '需要执行行动计划' : null,
    }
  }

  private requireStudent(actor: ActorContext): string {
    if (actor.role !== 'student' || !/^student:[1-9]\d*$/.test(actor.actorId)) {
      throw new LearningCoreError('forbidden', '只有学生可以管理学习行动')
    }
    return actor.actorId
  }

  private assertContext(context: CommandContext): void {
    if (!context.requestId.trim() || !context.correlationId.trim() || !context.idempotencyKey.trim() || !isUtc(context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '学习行动追踪上下文无效')
    }
  }

  private assertRoundRef(roundRef: string): void {
    if (!/^learning-round:[1-9]\d*$/.test(roundRef)) throw new LearningCoreError('invalid_command', '学习轮次引用无效')
  }

  private answers(value: { learned: string; uncertain: string }): { learned: string; uncertain: string } {
    if (!value || !validText(value.learned) || !validText(value.uncertain)) {
      throw new LearningCoreError('invalid_command', '反思卡内容无效')
    }
    return { learned: value.learned.trim(), uncertain: value.uncertain.trim() }
  }
}

export class InMemoryLearningCoachActionStore implements LearningCoachActionStore {
  private readonly rounds = new Map<string, StoredRound>()
  private readonly cards = new Map<string, { reflection: StoredReflection; action: StoredAction }>()
  readonly executionRecords: Array<{ actionRef: string; completedAt: string }> = []

  constructor(rounds: StoredRound[] = []) { rounds.forEach(round => this.rounds.set(round.roundRef, round)) }

  async readRound(input: { learnerRef: string; roundRef: string }) {
    const round = this.rounds.get(input.roundRef)
    return round?.learnerRef === input.learnerRef ? round : null
  }

  async readActionByRound(input: { learnerRef: string; roundRef: string }) {
    const card = this.cards.get(input.roundRef)
    return card?.action.learnerRef === input.learnerRef ? card : null
  }

  async createReflectionAndAction(input: { reflection: StoredReflection; action: StoredAction }) {
    const existing = this.cards.get(input.action.roundRef)
    if (existing) return existing
    const created = { reflection: input.reflection, action: input.action }
    this.cards.set(input.action.roundRef, created)
    return created
  }

  async readLatestOpenAction(learnerRef: string) {
    return [...this.cards.values()]
      .map(card => card.action)
      .filter(action => action.learnerRef === learnerRef && !action.completedAt)
      .sort((left, right) => right.scheduleStartLocalDate.localeCompare(left.scheduleStartLocalDate))[0] || null
  }

  async completeAction(input: { learnerRef: string; actionRef: string; completedAt: string }) {
    const card = [...this.cards.values()].find(value => value.action.actionRef === input.actionRef && value.action.learnerRef === input.learnerRef)
    if (!card) return null
    if (!card.action.completedAt) {
      card.action.completedAt = input.completedAt
      this.executionRecords.push({ actionRef: input.actionRef, completedAt: input.completedAt })
    }
    return card.action
  }
}

function validText(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 && [...value.trim()].length <= 1000 }
function isUtc(value: string): boolean { return typeof value === 'string' && Number.isFinite(Date.parse(value)) }
function numericSuffix(ref: string): string { return ref.split(':')[1]! }
function localDate(instant: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(instant))
    .reduce((value, part) => ({ ...value, [part.type]: part.value }), {} as Record<string, string>)
  return `${parts.year}-${parts.month}-${parts.day}`
}
function dayDistance(from: string, to: string): number {
  const fromMs = Date.parse(`${from}T00:00:00.000Z`)
  const toMs = Date.parse(`${to}T00:00:00.000Z`)
  return Math.floor((toMs - fromMs) / 86_400_000)
}
