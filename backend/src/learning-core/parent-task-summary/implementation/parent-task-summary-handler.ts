import {
  LearningAccessInvalidRequestError,
  LearningAccessUnavailableError,
  LearningCoreError,
  type LearningAccess,
} from '../../public/v1'
import type {
  ParentTaskCurrentFact,
  ParentTaskReminderFact,
  ParentTaskSummaryReminderReader,
  ParentTaskSummaryTaskReader,
} from '../../public/v1'
import type {
  ListParentTaskSummariesQuery,
  ParentTaskSummary,
  ParentTaskSummaryDetail,
  ParentTaskSummaryItem,
  ReadParentTaskSummaryQuery,
} from '../public/v1'
import { ParentTaskSummaryTokenCodec } from './parent-task-summary-token-codec'

const CAPABILITY = 'parent_task_summary.read' as const
const VIEW = 'parent_task_summary' as const

export class ParentTaskSummaryHandler implements ParentTaskSummary {
  constructor(
    private readonly access: LearningAccess,
    private readonly reminders: ParentTaskSummaryReminderReader,
    private readonly tasks: ParentTaskSummaryTaskReader,
    private readonly tokens: ParentTaskSummaryTokenCodec,
  ) {}

  async list(query: ListParentTaskSummariesQuery) {
    this.assertQuery(query)
    await this.authorize(query)
    const binding = this.binding(query)
    if (query.cursor !== undefined && (typeof query.cursor !== 'string' || !query.cursor.trim())) {
      throw new LearningCoreError('invalid_command', '任务摘要游标无效')
    }
    const cursor = query.cursor === undefined ? undefined : this.tokens.openCursor(query.cursor, binding)
    const asOf = cursor?.asOf ?? new Date().toISOString()
    const facts = await this.reminders.listForLearner({
      learnerRef: query.learnerRef,
      asOf,
      ...(cursor ? { after: { sentAt: cursor.lastSentAt, dailyTaskId: cursor.lastDailyTaskId } } : {}),
      take: 20,
    })
    const items = await Promise.all(facts.map(fact => this.item(query, fact)))
    const last = facts.length > 0 ? facts[facts.length - 1] : undefined
    return {
      items,
      cursor: facts.length === 20 && last
        ? this.tokens.cursor(binding, { asOf, lastSentAt: last.sentAt, lastDailyTaskId: this.taskId(last.taskRef) })
        : null,
    }
  }

  async read(query: ReadParentTaskSummaryQuery): Promise<ParentTaskSummaryDetail> {
    this.assertReadQuery(query)
    await this.authorize(query)
    const taskRef = this.tokens.openDestination(query.destination.ref, this.binding(query))
    const reminder = await this.reminders.findForLearnerTask({ learnerRef: query.learnerRef, taskRef })
    if (!reminder || reminder.taskRef !== taskRef || !this.utc(reminder.sentAt)) {
      throw new LearningCoreError('not_found', '任务摘要不可用')
    }
    const task = await this.tasks.findForLearnerTask({ learnerRef: query.learnerRef, taskRef })
    if (!task) throw new LearningCoreError('dependency_unavailable', '任务摘要暂时不可用')
    return { ...this.toItem(query, reminder, task), ...this.safeTask(task) }
  }

  private async item(query: ListParentTaskSummariesQuery, reminder: ParentTaskReminderFact): Promise<ParentTaskSummaryItem> {
    if (!this.canonicalTaskRef(reminder.taskRef) || !this.utc(reminder.sentAt)) {
      throw new LearningCoreError('dependency_unavailable', '任务提醒摘要不完整')
    }
    const task = await this.tasks.findForLearnerTask({ learnerRef: query.learnerRef, taskRef: reminder.taskRef })
    if (!task) throw new LearningCoreError('dependency_unavailable', '任务摘要暂时不可用')
    return this.toItem(query, reminder, task)
  }

  private toItem(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef'>, reminder: ParentTaskReminderFact, task: ParentTaskCurrentFact): ParentTaskSummaryItem {
    const current = this.safeTask(task)
    if (current.taskRef !== reminder.taskRef) throw new LearningCoreError('dependency_unavailable', '任务摘要归属不一致')
    return {
      safeTitle: ({ practice: '练习任务', review: '复习任务', lesson: '课程学习任务', daily: '每日学习任务' } as const)[current.taskType],
      lastReminderAt: reminder.sentAt,
      destination: { kind: 'parent_task_summary', ref: this.tokens.destination(this.binding(query), reminder.taskRef) },
    }
  }

  private safeTask(task: ParentTaskCurrentFact): ParentTaskCurrentFact {
    if (!this.canonicalTaskRef(task.taskRef) || !['practice', 'review', 'lesson', 'daily'].includes(task.taskType)
      || !['pending', 'completed', 'skipped'].includes(task.status) || !this.utc(task.plannedAt)
      || (task.dueAt !== null && !this.utc(task.dueAt))) {
      throw new LearningCoreError('dependency_unavailable', '任务摘要状态不完整')
    }
    return task
  }

  private async authorize(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef' | 'context'>): Promise<void> {
    try {
      const result = await this.access.authorize({ ...query, capability: CAPABILITY })
      if (result.decision !== 'allow') throw new LearningCoreError('not_found', '任务摘要不可用')
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if (error instanceof LearningAccessInvalidRequestError) throw new LearningCoreError('invalid_command', '任务摘要请求无效')
      if (error instanceof LearningAccessUnavailableError) throw new LearningCoreError('dependency_unavailable', '任务摘要授权暂时不可用')
      throw new LearningCoreError('dependency_unavailable', '任务摘要授权暂时不可用')
    }
  }

  private assertQuery(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef' | 'context'>): void {
    if (query.actor.role !== 'parent' || !this.canonicalParentRef(query.actor.actorId)
      || !this.canonicalLearnerRef(query.learnerRef) || !query.context.requestId.trim()
      || !query.context.correlationId.trim() || !this.utc(query.context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '任务摘要请求无效')
    }
  }

  private assertReadQuery(query: ReadParentTaskSummaryQuery): void {
    this.assertQuery(query)
    if (query.destination?.kind !== 'parent_task_summary' || !query.destination.ref?.trim()) {
      throw new LearningCoreError('invalid_command', '任务摘要目标无效')
    }
  }

  private binding(query: Pick<ListParentTaskSummariesQuery, 'actor' | 'learnerRef'>) {
    return { actorId: query.actor.actorId, role: 'parent' as const, learnerRef: query.learnerRef, view: VIEW }
  }

  private taskId(ref: string): number { return Number(ref.slice('daily-task:'.length)) }
  private canonicalTaskRef(value: string): value is `daily-task:${number}` { return /^daily-task:[1-9]\d*$/.test(value) && Number.isSafeInteger(this.taskId(value)) }
  private canonicalParentRef(value: string): value is `parent:${number}` { return /^parent:[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value.slice(7))) }
  private canonicalLearnerRef(value: string): value is `student:${number}` { return /^student:[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value.slice(8))) }
  private utc(value: string): boolean { return Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value }
}
