import { LearningCoreError, type SpacedRetestQuestionsProjection } from '../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../implementation/require-command-learning-ref'
import type { SpacedRetestQuestionSource } from '../../implementation/ports'

type QuestionRow = {
  id: number
  type: string
  title: string
  knowledgePointId: number | null
  knowledgePoints: Array<{ knowledgePointId: number }>
  options: Array<{ label: string; content: string }>
}
type Store = {
  studyTasksDaily: { findFirst(args: unknown): Promise<{ id: number } | null> }
  question: { findMany(args: unknown): Promise<QuestionRow[]> }
}

/** Prisma 只读安全字段；正确答案、解析和 option.isCorrect 永不穿过本 source。 */
export class PrismaSpacedRetestQuestionSource implements SpacedRetestQuestionSource {
  constructor(private readonly store: Store) {}

  async assertPendingTask(input: { learnerRef: string; taskRef: string; cycleRef: string }): Promise<void> {
    const task = await this.store.studyTasksDaily.findFirst({ where: {
      id: requireCanonicalNumericLearningRef(input.taskRef, 'daily-task'),
      userId: requireCanonicalNumericLearningRef(input.learnerRef, 'student'),
      sourceType: 'spaced_retest', sourceId: requireCanonicalNumericLearningRef(input.cycleRef, 'learning-evidence'),
      status: 'pending',
    }, select: { id: true } })
    if (!task) throw new LearningCoreError('not_found', '当前间隔复测任务不存在或不可读取')
  }

  async loadQuestions(input: { lessonRef: string; questionRefs: string[]; knowledgePointRefs: string[] }): Promise<SpacedRetestQuestionsProjection['questions']> {
    const questionIds = input.questionRefs.map(ref => requireCanonicalNumericLearningRef(ref, 'question'))
    const expectedKnowledgePointIds = new Set(input.knowledgePointRefs.map(ref => requireCanonicalNumericLearningRef(ref, 'knowledge-point')))
    const rows = await this.store.question.findMany({
      where: { id: { in: questionIds }, chapterId: requireCanonicalNumericLearningRef(input.lessonRef, 'lesson'), status: 1 },
      select: {
        id: true, type: true, title: true, knowledgePointId: true,
        knowledgePoints: { select: { knowledgePointId: true } },
        options: { orderBy: { sortOrder: 'asc' }, select: { label: true, content: true } },
      },
    })
    const byId = new Map(rows.map(row => [row.id, row]))
    if (byId.size !== 3 || questionIds.length !== 3) {
      throw new LearningCoreError('invalid_state', '本轮复测题目不存在或不属于该课时')
    }
    const actualKnowledgePointIds = new Set<number>()
    for (const row of rows) {
      if (row.knowledgePointId) actualKnowledgePointIds.add(row.knowledgePointId)
      for (const relation of row.knowledgePoints) actualKnowledgePointIds.add(relation.knowledgePointId)
    }
    if (actualKnowledgePointIds.size !== expectedKnowledgePointIds.size
      || [...actualKnowledgePointIds].some(id => !expectedKnowledgePointIds.has(id))) {
      throw new LearningCoreError('invalid_state', '本轮复测题目未完整覆盖初步掌握知识点')
    }
    return questionIds.map(id => {
      const row = byId.get(id)
      if (!row) throw new LearningCoreError('invalid_state', '本轮复测题目不完整')
      return { questionRef: `question:${row.id}`, type: row.type, stem: row.title,
        options: row.options.map(option => ({ label: option.label, content: option.content })) }
    })
  }
}

export function createPrismaSpacedRetestQuestionSource(store: unknown): PrismaSpacedRetestQuestionSource {
  return new PrismaSpacedRetestQuestionSource(store as Store)
}
