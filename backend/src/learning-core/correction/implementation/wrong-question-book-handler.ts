import type {
  WrongQuestionBook,
  WrongQuestionBookQuery,
  WrongQuestionBookResult,
} from '../public/v1'
import type { WrongQuestionBookReader } from './wrong-question-book-reader'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export class WrongQuestionBookHandler implements WrongQuestionBook {
  constructor(private readonly reader: WrongQuestionBookReader) {}

  async list(query: WrongQuestionBookQuery): Promise<WrongQuestionBookResult> {
    if (!isCanonicalNumericLearningRef(query.actorRef, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人错题本')
    }
    try {
      const items = await this.reader.list(query.actorRef)
      if (!Array.isArray(items) || items.some(item => !this.isValidItem(item))) {
        throw new Error('invalid wrong-question item')
      }
      return { items }
    } catch {
      throw new LearningCoreError('dependency_unavailable', '错题本暂时不可用')
    }
  }

  private isValidItem(item: unknown): item is WrongQuestionBookResult['items'][number] {
    if (!item || typeof item !== 'object') return false
    const value = item as Record<string, unknown>
    return isCanonicalNumericLearningRef(value.wrongQuestionRef, 'wrong-question')
      && isCanonicalNumericLearningRef(value.questionRef, 'question')
      && this.isOptionalString(value.subject)
      && typeof value.title === 'string'
      && this.isOptionalString(value.questionType)
      && this.isOptionalString(value.sourceCourseName)
      && this.isOptionalString(value.sourceLessonTitle)
      && Array.isArray(value.knowledgePoints)
      && value.knowledgePoints.every(point => typeof point === 'string')
      && Array.isArray(value.options)
      && value.options.every(option => this.isOption(option))
      && typeof value.learnerAnswer === 'string'
      && typeof value.correctAnswer === 'string'
      && this.isOptionalString(value.analysis)
      && typeof value.errorReason === 'string'
      && Number.isInteger(value.wrongCount)
      && Number(value.wrongCount) >= 0
      && value.resolved === (value.wrongCount === 0)
      && this.isCanonicalIsoDate(value.createdAt)
  }

  private isOptionalString(value: unknown): boolean {
    return value === undefined || typeof value === 'string'
  }

  private isOption(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false
    const option = value as Record<string, unknown>
    return typeof option.label === 'string' && typeof option.content === 'string'
  }

  private isCanonicalIsoDate(value: unknown): boolean {
    if (typeof value !== 'string') return false
    const date = new Date(value)
    return !Number.isNaN(date.valueOf()) && date.toISOString() === value
  }
}
