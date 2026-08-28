import { LearningCoreError } from '../../public/v1'
import type { LearningTaskScheduler } from '../../implementation/ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import type { LearningCalendarPolicy } from '../../plan/public/v1'

type TaskStore = {
  chapter: {
    findUnique(args: unknown): Promise<{ id: number; title: string } | null>
  }
  studyTasksDaily: {
    findFirst?(args: unknown): Promise<{ id: number; taskDate: Date | string; title: string; description: string | null; learningLocalDate: string; learningTimezone: string } | null>
    create?(args: unknown): Promise<{ id: number; taskDate: Date | string }>
    update?(args: unknown): Promise<{ id: number; taskDate: Date | string }>
    upsert?(args: unknown): Promise<{ id: number; taskDate: Date | string }>
  }
  $transaction?<T>(work: (transaction: TaskStore) => Promise<T>): Promise<T>
}

export class PrismaLearningTaskScheduler implements LearningTaskScheduler {
  constructor(private readonly store: TaskStore, private readonly calendarPolicy: LearningCalendarPolicy) {}

  async schedule(request: Parameters<LearningTaskScheduler['schedule']>[0]) {
    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const lessonId = requireCanonicalNumericLearningRef(request.unitRef, 'lesson')
    const cycleId = requireCanonicalNumericLearningRef(request.cycleRef, 'learning-evidence')
    const lesson = await this.store.chapter.findUnique({
      where: { id: lessonId },
      select: { id: true, title: true },
    })
    if (!lesson) throw new LearningCoreError('not_found', '复测课时不存在')

    const { localDate, timezone } = await this.calendarPolicy.localDate({ learnerRef: `student:${userId}`, occurredAt: request.dueAt })
    const taskDate = new Date(request.dueAt)
    if (!Number.isFinite(taskDate.getTime())) throw new LearningCoreError('invalid_command', '复测到期时间无效')
    const title = `复测：${lesson.title}`
    const description = '系统根据本轮初步掌握结果自动安排，请完成复测以确认稳定掌握。'
    const write = async (store: TaskStore) => {
      if (!store.studyTasksDaily.findFirst || !store.studyTasksDaily.create || !store.studyTasksDaily.update) {
        if (!store.studyTasksDaily.upsert) throw new LearningCoreError('dependency_unavailable', '复测任务持久化能力不可用')
        return store.studyTasksDaily.upsert({ where: { userId_taskDate_sourceType_sourceId: { userId, taskDate, sourceType: 'spaced_retest', sourceId: cycleId } }, update: { title, description }, create: { userId, taskType: 'review', sourceType: 'spaced_retest', sourceId: cycleId, title, description, status: 'pending', taskDate, learningLocalDate: localDate, learningTimezone: timezone } })
      }
      const existing = await store.studyTasksDaily.findFirst({ where: { userId, sourceType: 'spaced_retest', sourceId: cycleId } })
      const scheduleChanged = !!existing && (
        new Date(existing.taskDate).toISOString() !== taskDate.toISOString()
        || existing.learningLocalDate !== localDate
        || existing.learningTimezone !== timezone
      )
      const task = !existing ? await store.studyTasksDaily.create({ data: { userId, taskType: 'review', sourceType: 'spaced_retest', sourceId: cycleId, title, description, status: 'pending', taskDate, learningLocalDate: localDate, learningTimezone: timezone } })
        : !scheduleChanged && existing.title === title && existing.description === description ? existing
        : await store.studyTasksDaily.update({ where: { id: existing.id }, data: { title, description, ...(scheduleChanged ? { taskDate, learningLocalDate: localDate, learningTimezone: timezone } : {}) } })
      return task
    }
    let task: { id: number; taskDate: Date | string }
    try {
      task = this.store.$transaction ? await this.store.$transaction(write) : await write(this.store)
    } catch (error: any) {
      // The legacy unique key includes taskDate, but concurrent current writers
      // can still race the source-identity lookup.  A unique conflict is a
      // replay only after an exact learner/source row is visible and safe.
      if (error?.code !== 'P2002' || !this.store.studyTasksDaily.findFirst) throw error
      const replay = await this.store.studyTasksDaily.findFirst({ where: { userId, sourceType: 'spaced_retest', sourceId: cycleId } })
      if (!replay || replay.title !== title || replay.description !== description
        || new Date(replay.taskDate).toISOString() !== taskDate.toISOString()
        || replay.learningLocalDate !== localDate || replay.learningTimezone !== timezone) {
        throw new LearningCoreError('dependency_unavailable', '复测任务并发重放不一致')
      }
      task = replay
    }
    return {
      taskRef: `daily-task:${task.id}`,
      dueAt: new Date(task.taskDate).toISOString(),
    }
  }

}
