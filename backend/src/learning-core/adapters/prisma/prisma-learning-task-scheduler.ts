import { LearningCoreError } from '../../public/v1'
import type { LearningTaskScheduler } from '../../implementation/ports'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'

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
    const userId = requireCanonicalNumericLearningRef(request.learnerRef, 'student')
    const lessonId = requireCanonicalNumericLearningRef(request.unitRef, 'lesson')
    const cycleId = requireCanonicalNumericLearningRef(request.cycleRef, 'learning-evidence')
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
          sourceType: 'spaced_retest',
          sourceId: cycleId,
        },
      },
      update: { title, description },
      create: {
        userId,
        taskType: 'review',
        sourceType: 'spaced_retest',
        sourceId: cycleId,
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

}
