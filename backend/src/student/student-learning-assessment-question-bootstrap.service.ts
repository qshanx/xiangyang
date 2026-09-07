import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { canonicalReviewedQuestionContentHash, isCompleteReviewedQuestionContent } from '../learning-core/content/implementation/reviewed-question-content'
import { LearningCoreError } from '../learning-core/public/v1'

type AssessmentKind = 'pre_class' | 'post_class'

/**
 * Issue #530: student assessment creation only reads the teacher-prepared
 * fixed question bank. It never calls AI, never writes questions, and blocks
 * with 题库待准备 when the reviewed baseline is incomplete — students wait
 * for the teacher to generate the bank instead of receiving live items.
 */
@Injectable()
export class StudentLearningAssessmentQuestionBootstrapService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async ensure(input: { learnerId: number; lessonId: number; knowledgePointId: number; kind: AssessmentKind }) {
    const lesson = await this.prisma.chapter.findFirst({
      where: { id: input.lessonId },
      select: { id: true },
    })
    const knowledgePoint = await this.prisma.knowledgePoint.findFirst({
      where: { id: input.knowledgePointId, chapterId: input.lessonId },
      select: { id: true },
    })
    if (!lesson || !knowledgePoint) throw new NotFoundException('学习范围不存在或知识点不属于当前课时')

    const questions = await this.prisma.question.findMany({
      where: {
        chapterId: input.lessonId,
        knowledgePointId: input.knowledgePointId,
        reviewStatus: 'approved',
        status: 1,
        contentHash: { not: null },
        sourceLabel: { not: null },
        OR: [{ authoringState: null }, { authoringState: 'published_ready' }],
      },
      select: {
        type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true,
        chapterId: true, knowledgePointId: true, origin: true, sourceLabel: true, contentHash: true,
        knowledgePoints: { select: { knowledgePointId: true } },
        options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
      },
    })
    const usable = questions.filter(question => question.knowledgePointId === input.knowledgePointId
      && question.knowledgePoints.some(item => item.knowledgePointId === input.knowledgePointId)
      && isCompleteReviewedQuestionContent(question)
      && question.contentHash === canonicalReviewedQuestionContentHash(question))
    const types = usable.map(question => question.type)

    if (!this.hasFixedBankBaseline(types)) this.notReady()

    const required = input.kind === 'pre_class'
      ? ['choice', 'fill_blank', 'choice']
      : ['choice', 'choice', 'fill_blank', 'fill_blank', 'written_response']
    if (this.missingKinds(required, types).length > 0) this.notReady()
  }

  private hasFixedBankBaseline(types: string[]) {
    return this.missingKinds(['choice', 'choice', 'choice', 'choice', 'fill_blank', 'fill_blank', 'fill_blank', 'written_response'], types).length === 0
  }

  private missingKinds(required: readonly string[], existing: readonly string[]) {
    const remaining = [...existing]
    return required.filter(type => {
      const index = remaining.indexOf(type)
      if (index >= 0) { remaining.splice(index, 1); return false }
      return true
    })
  }

  private notReady(): never {
    throw new LearningCoreError('invalid_state', '题库待准备，请等待老师生成本课题库后再继续')
  }
}
