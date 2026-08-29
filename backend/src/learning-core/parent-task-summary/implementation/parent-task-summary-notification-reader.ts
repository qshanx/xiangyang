import type { ParentTaskSummaryReminderReader, ParentTaskSummaryTaskReader } from '../../intervention/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import type { ParentTaskSummaryDestination } from '../public/v1'
import { ParentTaskSummaryTokenCodec } from './parent-task-summary-token-codec'

export const PARENT_TASK_SUMMARY_NOTIFICATION_READER = Symbol('PARENT_TASK_SUMMARY_NOTIFICATION_READER')
export type ParentTaskSummaryNotification = { sourceIdentity: string; occurredAt: string; destination: ParentTaskSummaryDestination }
export interface ParentTaskSummaryNotificationReader {
  list(input: { actor: { actorId: `parent:${number}`; role: 'parent' }; learnerRef: `student:${number}`; asOf: string }): Promise<ParentTaskSummaryNotification[]>
}

/** Private Feed source: it owns task-reminder pagination and never exposes task facts to the Feed. */
export class ParentTaskSummaryNotificationReaderHandler implements ParentTaskSummaryNotificationReader {
  constructor(private readonly reminders: ParentTaskSummaryReminderReader, private readonly tasks: ParentTaskSummaryTaskReader, private readonly tokens: ParentTaskSummaryTokenCodec) {}

  async list(input: Parameters<ParentTaskSummaryNotificationReader['list']>[0]): Promise<ParentTaskSummaryNotification[]> {
    const binding = { actorId: input.actor.actorId, role: 'parent' as const, learnerRef: input.learnerRef, view: 'parent_task_summary' as const }
    const items: ParentTaskSummaryNotification[] = []
    let after: { sentAt: string; dailyTaskId: number } | undefined
    for (;;) {
      const page = await this.reminders.listForLearner({ learnerRef: input.learnerRef, asOf: input.asOf, ...(after ? { after } : {}), take: 20 })
      if (page.length > 20) throw new LearningCoreError('dependency_unavailable', '任务提醒通知分页不完整')
      for (const reminder of page) {
        if (!/^daily-task:[1-9]\d*$/.test(reminder.taskRef) || !this.utc(reminder.sentAt) || reminder.sentAt > input.asOf) throw new LearningCoreError('dependency_unavailable', '任务提醒通知数据无效')
        const task = await this.tasks.findForLearnerTask({ learnerRef: input.learnerRef, taskRef: reminder.taskRef })
        if (!task || task.taskRef !== reminder.taskRef || !['practice', 'review', 'lesson', 'daily'].includes(task.taskType)) throw new LearningCoreError('dependency_unavailable', '任务提醒通知暂不可用')
        items.push({ sourceIdentity: `task-reminder:${reminder.taskRef}`, occurredAt: reminder.sentAt, destination: { kind: 'parent_task_summary', ref: this.tokens.destination(binding, reminder.taskRef) } })
      }
      if (page.length < 20) return items
      const last = page[page.length - 1]
      const dailyTaskId = Number(last.taskRef.slice('daily-task:'.length))
      if (!Number.isSafeInteger(dailyTaskId) || dailyTaskId < 1) throw new LearningCoreError('dependency_unavailable', '任务提醒通知游标无效')
      after = { sentAt: last.sentAt, dailyTaskId }
    }
  }

  private utc(value: string) { const date = new Date(value); return Number.isFinite(date.getTime()) && date.toISOString() === value }
}
