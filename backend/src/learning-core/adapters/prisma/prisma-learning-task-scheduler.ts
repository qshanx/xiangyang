import { LearningCoreError } from '../../public/v1'
import type { LearningTaskScheduler } from '../../implementation/ports'

type TaskStore = {
  chapter: {
    findUnique(args: unknown): Promise<{ id: number; title: string } | null>
  }
  studyTasksDaily: {
    upsert(args: unknown): Promise<{ id: number; taskDate: Date | string }>
  }
}

export class PrismaLearningTaskScheduler implements LearningTaskScheduler {
  constructor(private readonly store: TaskStore) {}

  async schedule(request: Parameters<LearningTaskScheduler['schedule']>[0]) {
    const userId = this.readNumericRef(request.learnerRef, 'student')
    const lessonId = this.readNumericRef(request.unitRef, 'lesson')
    const lesson = await this.store.chapter.findUnique({
      where: { id: lessonId },
      select: { id: true, title: true },
    })
    if (!lesson) throw new LearningCoreError('not_found', '复测课时不存在')

    const taskDate = new Date(request.dueAt)
    taskDate.setUTCHours(0, 0, 0, 0)
    const title = `复测：${lesson.title}`
    const description = '系统根据本轮初步掌握结果自动安排，请完成复测以确认稳定掌握。'
    const task = await this.store.studyTasksDaily.upsert({
      where: {
        userId_taskDate_sourceType_sourceId: {
          userId,
          taskDate,
          sourceType: 'auto_generate',
          sourceId: lessonId,
        },
      },
      update: { title, description },
      create: {
        userId,
        taskType: 'review',
        sourceType: 'auto_generate',
        sourceId: lessonId,
        title,
        description,
        status: 'pending',
        taskDate,
      },
    })
    return {
      taskRef: `daily-task:${task.id}`,
      dueAt: new Date(task.taskDate).toISOString(),
    }
  }

  private readNumericRef(ref: string, prefix: string): number {
    const value = Number(ref.slice(prefix.length + 1))
    if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
      throw new LearningCoreError('invalid_command', `无效的 ${prefix} 引用`)
    }
    return value
  }
}
