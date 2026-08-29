import { LearningCoreError, type ReinforcementPracticeQuestionsProjection } from '../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import type { ReinforcementPracticeScope, ReinforcementPracticeSource } from '../../implementation/ports'

type TaskRow = { sourceId: number | null }
type Store = {
  studyTasksDaily: { findFirst(args: unknown): Promise<TaskRow | null> }
}

/**
 * 旧三题强化 target 已退役。保留这个 source 仅让兼容 HTTP 得到明确 unavailable，
 * 而不是从历史计划 JSON 继续恢复第二套选题/提交语义。
 */
export class PrismaReinforcementPracticeSource implements ReinforcementPracticeSource {
  constructor(private readonly store: Store) {}

  async loadTaskScope(input: {
    learnerRef: string
    taskRef: string
    lessonRef: string
    knowledgePointRef: string
  }, options: { allowCompleted: boolean }): Promise<ReinforcementPracticeScope> {
    const task = await this.store.studyTasksDaily.findFirst({
      where: {
        id: requireCanonicalNumericLearningRef(input.taskRef, 'daily-task'),
        userId: requireCanonicalNumericLearningRef(input.learnerRef, 'student'),
        sourceType: 'learning_plan_item', status: options.allowCompleted ? { in: ['pending', 'completed'] } : 'pending',
      },
      select: { sourceId: true },
    })
    if (!task?.sourceId) throw new LearningCoreError('not_found', '强化练习任务不存在或不可读取')
    throw new LearningCoreError('dependency_unavailable', '旧三题强化计划已退役')
  }

  async loadQuestions(scope: ReinforcementPracticeScope): Promise<ReinforcementPracticeQuestionsProjection['questions']> {
    void scope
    throw new LearningCoreError('dependency_unavailable', '旧三题强化计划已退役')
  }
}

export function createPrismaReinforcementPracticeSource(store: unknown): PrismaReinforcementPracticeSource {
  return new PrismaReinforcementPracticeSource(store as Store)
}
