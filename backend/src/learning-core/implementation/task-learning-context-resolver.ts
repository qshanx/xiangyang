import type { ContentScope } from '../content/public/v1'
import type { ActorContext } from '../public/v1'

/**
 * 任务绑定学习的内部契约。
 *
 * 它刻意不属于 public/v1：各端只提交 taskRef，任务归属、教材范围和周期关联
 * 都由 LearningUnit 在深模块内部取得，避免 Controller 了解任务存储结构。
 */
export type TaskLearningContext = {
  correlationId: string
  causationId: string
  contentScope?: ContentScope
  knowledgeBaseRef?: string
}

export interface TaskLearningContextResolver {
  resolve(input: {
    actor: ActorContext
    taskRef: string
  }): Promise<TaskLearningContext>
}
