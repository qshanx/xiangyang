import { LearningCoreError } from '../../../public/v1/errors'
import type {
  ParentTaskCurrentFact,
  ParentTaskReminderFact,
  ParentTaskSummaryReminderReader,
  ParentTaskSummaryTaskReader,
} from '../../public/v1'

export class InMemoryParentTaskSummaryReminderReader implements ParentTaskSummaryReminderReader {
  constructor(private readonly facts: Array<ParentTaskReminderFact & { learnerRef: `student:${number}` }>) {}

  async listForLearner(input: {
    learnerRef: `student:${number}`
    asOf: string
    after?: { sentAt: string; dailyTaskId: number }
    take: 20
  }): Promise<ParentTaskReminderFact[]> {
    if (input.take !== 20) throw new LearningCoreError('invalid_command', '任务摘要分页无效')
    return this.facts
      .filter(fact => fact.learnerRef === input.learnerRef && fact.sentAt <= input.asOf)
      .filter(fact => !input.after || fact.sentAt < input.after.sentAt || (fact.sentAt === input.after.sentAt && this.id(fact.taskRef) < input.after.dailyTaskId))
      .sort((left, right) => right.sentAt.localeCompare(left.sentAt) || this.id(right.taskRef) - this.id(left.taskRef))
      .slice(0, 20)
      .map(({ taskRef, sentAt }) => ({ taskRef, sentAt }))
  }

  async findForLearnerTask(input: { learnerRef: `student:${number}`; taskRef: `daily-task:${number}` }): Promise<ParentTaskReminderFact | null> {
    const fact = this.facts.find(item => item.learnerRef === input.learnerRef && item.taskRef === input.taskRef)
    return fact ? { taskRef: fact.taskRef, sentAt: fact.sentAt } : null
  }

  private id(ref: `daily-task:${number}`): number { return Number(ref.slice('daily-task:'.length)) }
}

export class InMemoryParentTaskSummaryTaskReader implements ParentTaskSummaryTaskReader {
  constructor(private readonly facts: Array<ParentTaskCurrentFact & { learnerRef: `student:${number}` }>) {}

  async findForLearnerTask(input: { learnerRef: `student:${number}`; taskRef: `daily-task:${number}` }): Promise<ParentTaskCurrentFact | null> {
    const fact = this.facts.find(item => item.learnerRef === input.learnerRef && item.taskRef === input.taskRef)
    return fact ? { taskRef: fact.taskRef, taskType: fact.taskType, status: fact.status, plannedAt: fact.plannedAt, dueAt: fact.dueAt } : null
  }
}
