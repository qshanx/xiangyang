import { Controller, Get, Header, Inject, Req } from '@nestjs/common'
import {
  LearningCoreError,
  WRONG_QUESTION_BOOK,
} from '../learning-core/public/v1'
import type { WrongQuestionBookHandler } from '../learning-core/correction/implementation/wrong-question-book-handler'
import type { WrongQuestionBookLegacyItem } from '../learning-core/correction/implementation/wrong-question-book-legacy'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import {
  STUDENT_WRONG_QUESTION_LEGACY_MASTERY,
  type StudentWrongQuestionLegacyMasteryReader,
} from './student-wrong-question-legacy-mastery'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('student')
@Controller('student')
export class StudentWrongQuestionBookController {
  constructor(
    @Inject(WRONG_QUESTION_BOOK) private readonly book: Pick<WrongQuestionBookHandler, 'listLegacy'>,
    @Inject(STUDENT_WRONG_QUESTION_LEGACY_MASTERY)
    private readonly legacyMastery: StudentWrongQuestionLegacyMasteryReader,
  ) {}

  @Get('wrong-questions')
  @Header('Cache-Control', 'private, no-store')
  async getWrongQuestions(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生可读取本人错题本')
      }
      const result = await this.book.listLegacy(`student:${req.user.id}`)
      const masteryByWrongQuestionId = await this.legacyMastery.list(Number(req.user.id))
      return result.items.map(item => this.toLegacyItem(item, masteryByWrongQuestionId))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private toLegacyItem(item: WrongQuestionBookLegacyItem, masteryByWrongQuestionId: Map<number, number>) {
    const id = this.readRefId(item.wrongQuestionRef, 'wrong-question')
    return {
      id,
      questionId: this.readRefId(item.questionRef, 'question'),
      subject: item.subject ?? null,
      title: item.title,
      questionType: item.questionType ?? null,
      sourceCourseName: item.sourceCourseName ?? null,
      sourceLessonTitle: item.sourceLessonTitle ?? null,
      knowledgePoints: item.knowledgePoints,
      coachingStarted: item.coachingStarted === true,
      options: item.options,
      userAnswer: item.learnerAnswer,
      correctAnswer: item.correctAnswer,
      analysis: item.analysis ?? null,
      errorReason: item.errorReason,
      wrongCount: item.wrongCount,
      resolved: item.resolved,
      isMastered: masteryByWrongQuestionId.get(id) ?? 0,
      createdAt: item.createdAt,
    }
  }

  private readRefId(ref: string, prefix: 'wrong-question' | 'question'): number {
    const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(ref)
    if (!match) {
      throw new LearningCoreError('dependency_unavailable', '错题本返回了无效引用')
    }
    return Number(match[1])
  }
}
