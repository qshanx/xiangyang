import type { ContentScope } from '../../content/public/v1'
import { LearningCoreError } from '../../public/v1'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type {
  TaskLearningContext,
  TaskLearningContextResolver,
} from '../../implementation/task-learning-context-resolver'
import { readTeacherTaskPublicationContext } from '../implementation/teacher-task-publication-context'

type TaskRow = {
  id: number
  status: string
  sourceType: string | null
  sourceId: number | null
}

type PublicationRow = {
  id: number
  correlationId: string
  contentScope: unknown
  guidance: unknown
}

type TaskLearningContextStore = {
  studyTasksDaily: {
    findFirst(args: unknown): Promise<TaskRow | null>
  }
  teacherTaskPublication: {
    findUnique(args: unknown): Promise<PublicationRow | null>
  }
  knowledgeDocument: {
    findUnique(args: unknown): Promise<{ id: number; knowledgeBaseId: number } | null>
  }
}

/**
 * 将已派发给学生的教师任务恢复成 LearningUnit 所需的可信上下文。
 * 内容访问仍由 ContentSupply 在实际检索时按学生身份复核；这里不把教师权限
 * 当作学生的内容授权。
 */
export class PrismaTaskLearningContextResolver implements TaskLearningContextResolver {
  constructor(private readonly store: TaskLearningContextStore) {}

  async resolve(input: { actor: { actorId: string; role: string }; taskRef: string }): Promise<TaskLearningContext> {
    const learnerId = readCanonicalNumericLearningRef(input.actor.actorId, 'student')
    const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    if (input.actor.role !== 'student' || learnerId === null || taskId === null) {
      throw new LearningCoreError('invalid_command', '任务学习上下文引用无效')
    }
    try {
      const task = await this.store.studyTasksDaily.findFirst({
        where: { id: taskId, userId: learnerId },
        select: { id: true, status: true, sourceType: true, sourceId: true },
      })
      if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
      if (task.status !== 'pending' && task.status !== 'completed') {
        throw new LearningCoreError('invalid_state', '当前任务状态不允许进入学习')
      }
      if (task.sourceType !== 'teacher_assignment' || !task.sourceId) {
        throw new LearningCoreError('invalid_state', '当前任务没有可继承的教师学习上下文')
      }
      const publication = await this.store.teacherTaskPublication.findUnique({
        where: { id: task.sourceId },
        select: { id: true, correlationId: true, contentScope: true, guidance: true },
      })
      if (!publication) throw new LearningCoreError('invalid_state', '教师任务发布批次不存在')
      const context = readTeacherTaskPublicationContext(publication)
      return {
        correlationId: context.correlationId,
        causationId: context.publicationRef,
        ...(context.contentScope
          ? await this.resolveContentScope(context.contentScope)
          : {}),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '任务学习上下文暂时无法读取')
    }
  }

  private async resolveContentScope(contentScope: ContentScope): Promise<{
    contentScope: ContentScope
    knowledgeBaseRef: string
  }> {
    const documentId = readCanonicalNumericLearningRef(contentScope.documentRef, 'document')
    if (documentId === null) {
      throw new LearningCoreError('invalid_state', '教师任务教材范围无效')
    }
    const document = await this.store.knowledgeDocument.findUnique({
      where: { id: documentId },
      select: { id: true, knowledgeBaseId: true },
    })
    if (!document) throw new LearningCoreError('invalid_state', '教师任务教材文档不存在')
    return {
      contentScope,
      knowledgeBaseRef: `knowledge-base:${document.knowledgeBaseId}`,
    }
  }
}
