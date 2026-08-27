import { LearningCoreError, type ReinforcementPracticeQuestionsProjection } from '../../public/v1'
import { isPlanItemAction } from '../../plan/public/v1/plan-item-action'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import type { ReinforcementPracticeScope, ReinforcementPracticeSource } from '../../implementation/ports'

type TaskRow = { sourceId: number | null }
type PlanItemRow = { sourceType: string; action: unknown }
type QuestionRow = {
  id: number
  type: string
  title: string
  knowledgePointId: number | null
  knowledgePoints: Array<{ knowledgePointId: number }>
  options: Array<{ label: string; content: string }>
}
type Store = {
  studyTasksDaily: { findFirst(args: unknown): Promise<TaskRow | null> }
  learningPlanItem: { findUnique(args: unknown): Promise<PlanItemRow | null> }
  question: { findMany(args: unknown): Promise<QuestionRow[]> }
}

/**
 * 物化任务只可回查自己的 LearningPlanItem 快照。读取选项时刻意不 select
 * correctAnswer、analysis 或 option.isCorrect，页面永远拿不到答案。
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
    const item = await this.store.learningPlanItem.findUnique({
      where: { id: task.sourceId }, select: { sourceType: true, action: true },
    })
    if (!item || item.sourceType !== 'unmastered_reinforcement' || !isPlanItemAction(item.action)) {
      throw new LearningCoreError('invalid_state', '强化练习任务没有有效计划范围')
    }
    const target = item.action.target
    if (target.kind !== 'reinforcement_practice'
      || target.lessonRef !== input.lessonRef
      || target.knowledgePointRef !== input.knowledgePointRef) {
      throw new LearningCoreError('invalid_state', '强化练习任务范围不匹配')
    }
    return {
      lessonRef: target.lessonRef, knowledgePointRef: target.knowledgePointRef,
      questionRefs: target.questionRefs,
    }
  }

  async loadQuestions(scope: ReinforcementPracticeScope): Promise<ReinforcementPracticeQuestionsProjection['questions']> {
    const questionIds = scope.questionRefs.map(ref => requireCanonicalNumericLearningRef(ref, 'question'))
    const lessonId = requireCanonicalNumericLearningRef(scope.lessonRef, 'lesson')
    const knowledgePointId = requireCanonicalNumericLearningRef(scope.knowledgePointRef, 'knowledge-point')
    const rows = await this.store.question.findMany({
      where: {
        id: { in: questionIds }, chapterId: lessonId, status: 1,
        OR: [{ knowledgePointId }, { knowledgePoints: { some: { knowledgePointId } } }],
      },
      select: {
        id: true, type: true, title: true, knowledgePointId: true,
        knowledgePoints: { select: { knowledgePointId: true } },
        options: { orderBy: { sortOrder: 'asc' }, select: { label: true, content: true } },
      },
    })
    const byId = new Map(rows.map(row => [row.id, row]))
    if (byId.size !== 3) throw new LearningCoreError('invalid_state', '强化练习题目不存在或不属于该课时知识点')
    return questionIds.map(id => {
      const question = byId.get(id)
      if (!question) throw new LearningCoreError('invalid_state', '强化练习题目不完整')
      const belongs = question.knowledgePointId === knowledgePointId
        || question.knowledgePoints.some(relation => relation.knowledgePointId === knowledgePointId)
      if (!belongs) throw new LearningCoreError('invalid_state', '强化练习题目不属于计划知识点')
      return {
        questionRef: `question:${question.id}`, type: question.type, stem: question.title,
        options: question.options.map(option => ({ label: option.label, content: option.content })),
      }
    })
  }
}

export function createPrismaReinforcementPracticeSource(store: unknown): PrismaReinforcementPracticeSource {
  return new PrismaReinforcementPracticeSource(store as Store)
}
