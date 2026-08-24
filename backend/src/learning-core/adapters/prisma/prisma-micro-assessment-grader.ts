import type { MicroAssessmentGrade } from '../../public/v1'
import type { MicroAssessmentGrader } from '../../implementation/ports'
import { LearningCoreError } from '../../public/v1'

type QuestionRow = {
  id: number
  correctAnswer: string
  title?: string
  type?: string
  analysis?: string | null
  knowledgePointId?: number | null
  knowledgePoints?: Array<{ knowledgePointId: number }>
}

type QuestionStore = {
  question: {
    findMany(args: unknown): Promise<QuestionRow[]>
  }
}

export class PrismaMicroAssessmentGrader implements MicroAssessmentGrader {
  constructor(private readonly store: QuestionStore) {}

  async grade(request: Parameters<MicroAssessmentGrader['grade']>[0]): Promise<MicroAssessmentGrade> {
    const lessonId = this.readNumericRef(request.unitRef, 'lesson')
    const questionIds = request.responses.map(response => (
      this.readNumericRef(response.questionRef, 'question')
    ))
    const questions = await this.store.question.findMany({
      where: {
        id: { in: questionIds },
        chapterId: lessonId,
        status: 1,
      },
      select: {
        id: true,
        correctAnswer: true,
        title: true,
        type: true,
        analysis: true,
        knowledgePointId: true,
        knowledgePoints: { select: { knowledgePointId: true } },
      },
    })
    const byId = new Map(questions.map(question => [question.id, question]))
    if (byId.size !== questionIds.length) {
      throw new LearningCoreError('not_found', '微测题目不存在或不属于当前课时')
    }

    const knowledgePointIds = new Set<number>()
    for (const question of questions) {
      if (question.knowledgePointId) knowledgePointIds.add(question.knowledgePointId)
      for (const relation of question.knowledgePoints || []) {
        knowledgePointIds.add(relation.knowledgePointId)
      }
    }
    return {
      items: request.responses.map(response => {
        const questionId = this.readNumericRef(response.questionRef, 'question')
        const question = byId.get(questionId)!
        const correct = this.normalize(response.answer) === this.normalize(question.correctAnswer)
        return {
          questionRef: response.questionRef,
          correct,
          userAnswer: response.answer,
          ...(question.title !== undefined ? { title: question.title } : {}),
          ...(question.type !== undefined ? { type: question.type } : {}),
          ...(!correct ? { correctAnswer: question.correctAnswer } : {}),
          ...(question.analysis !== undefined ? { analysis: question.analysis } : {}),
        }
      }),
      knowledgePointRefs: [...knowledgePointIds].map(id => `knowledge-point:${id}`),
    }
  }

  private normalize(value: string): string {
    return value.trim().toUpperCase()
  }

  private readNumericRef(ref: string, prefix: string): number {
    const value = Number(ref.slice(prefix.length + 1))
    if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
      throw new LearningCoreError('invalid_command', `无效的 ${prefix} 引用`)
    }
    return value
  }
}
