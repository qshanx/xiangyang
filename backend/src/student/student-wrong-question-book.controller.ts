import { Controller, Get, Header, Inject, Query, Req } from '@nestjs/common'
import {
  LearningCoreError,
} from '../learning-core/public/v1'
import { STUDENT_WRONG_QUESTION_LEGACY_BOOK, type StudentWrongQuestionLegacyBook, type StudentWrongQuestionLegacyItem } from './student-wrong-question-legacy-book'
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
    @Inject(STUDENT_WRONG_QUESTION_LEGACY_BOOK) private readonly book: StudentWrongQuestionLegacyBook,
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

  @Get('wrong-questions/reflection')
  @Header('Cache-Control', 'private, no-store')
  async getWrongQuestionReflection(@Req() req: any, @Query('range') range: unknown) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生可读取本人错题复盘')
      }
      if (!this.book.reflectionLegacy) {
        throw new LearningCoreError('dependency_unavailable', '错题复盘暂时不可用')
      }
      return await this.book.reflectionLegacy(`student:${req.user.id}`, range === undefined ? 'today' : range)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  /** Lightweight dashboard summary, including the next due review's title and dates. */
  @Get('wrong-questions/summary')
  @Header('Cache-Control', 'private, no-store')
  async getWrongQuestionSummary(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生可读取本人错题本')
      }
      return await this.book.summaryLegacy(`student:${req.user.id}`)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private toLegacyItem(item: StudentWrongQuestionLegacyItem, masteryByWrongQuestionId: Map<number, number>) {
    const id = this.readRefId(item.wrongQuestionRef, 'wrong-question')
    return {
      id,
      ...(item.canCorrectOriginal ? { canCorrectOriginal: true } : {}),
      notebookId: item.notebookId ?? null,
      questionId: this.readRefId(item.questionRef, 'question'),
      subject: item.subject ?? null,
      title: item.title,
      questionType: item.questionType ?? null,
      sourceCourseName: item.sourceCourseName ?? null,
      sourceLessonTitle: item.sourceLessonTitle ?? null,
      knowledgePoints: item.knowledgePoints,
      knowledgePointStatus: item.knowledgePointStatus ?? 'missing',
      ...(item.catalogKnowledgePoints?.length ? { catalogKnowledgePoints: item.catalogKnowledgePoints } : {}),
      coachingStarted: item.coachingStarted === true,
      ...(item.coachingCompletedAt ? { coachingCompletedAt: item.coachingCompletedAt } : {}),
      hasSourceImage: item.hasSourceImage === true,
      options: item.options,
      userAnswer: item.learnerAnswer,
      correctAnswer: item.correctAnswer,
      analysis: item.analysis ?? null,
      errorReason: item.errorReason,
      wrongCount: item.wrongCount,
      errorOccurrenceCount: item.errorOccurrenceCount ?? null,
      resolved: item.resolved,
      ...(item.reviewSchedule ? { reviewSchedule: item.reviewSchedule } : {}),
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
