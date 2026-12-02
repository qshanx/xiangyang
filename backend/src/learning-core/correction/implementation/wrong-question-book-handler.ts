import type { WrongQuestionBook, WrongQuestionLifecycleQuery, WrongQuestionLifecycleView } from '../public/v1'
import type { WrongQuestionBookLegacyItem, WrongQuestionBookSummary } from './wrong-question-book-legacy'
import type { WrongQuestionReflection } from './wrong-question-reflection'
import type { WrongQuestionLifecycleReader } from './wrong-question-lifecycle-writer'
import type { WrongQuestionBookReader } from './wrong-question-book-reader'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export class WrongQuestionBookHandler implements WrongQuestionBook {
  constructor(
    private readonly reader: WrongQuestionBookReader,
    private readonly lifecycle?: WrongQuestionLifecycleReader,
  ) {}

  async listLegacy(actorRef: string): Promise<{ items: WrongQuestionBookLegacyItem[] }> {
    if (!isCanonicalNumericLearningRef(actorRef, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人错题本')
    }
    try {
      const items = await this.reader.list(actorRef)
      if (!Array.isArray(items) || items.some(item => !this.isValidItem(item))) {
        throw new Error('invalid wrong-question item')
      }
      return { items }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '错题本暂时不可用')
    }
  }

  async summaryLegacy(actorRef: string): Promise<WrongQuestionBookSummary> {
    if (!isCanonicalNumericLearningRef(actorRef, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人错题本')
    }
    try {
      const summary = await this.reader.summary(actorRef)
      if (!this.isValidSummary(summary)) throw new Error('invalid wrong-question summary')
      return summary
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '错题本暂时不可用')
    }
  }

  async reflectionLegacy(actorRef: string, range: unknown): Promise<WrongQuestionReflection> {
    if (!isCanonicalNumericLearningRef(actorRef, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可读取本人错题复盘')
    }
    if (range !== 'today' && range !== 'week' && range !== 'month') {
      throw new LearningCoreError('invalid_command', '复盘时间范围无效')
    }
    try {
      if (!this.reader.reflection) throw new Error('wrong question reflection reader missing')
      return await this.reader.reflection(actorRef, range)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '错题复盘暂时不可用')
    }
  }

  async readLifecycle(query: WrongQuestionLifecycleQuery): Promise<WrongQuestionLifecycleView> {
    this.requireStudent(query.actorRef)
    try {
      if (!this.lifecycle) throw new Error('missing lifecycle processor')
      const view = await this.lifecycle.read(query)
      if (!this.isValidLifecycleView(view)) throw new Error('invalid lifecycle view')
      return view
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '错题生命周期暂时不可用')
    }
  }

  private requireStudent(actorRef: string): void {
    if (!isCanonicalNumericLearningRef(actorRef, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可访问本人错题生命周期')
    }
  }

  private isValidSummary(value: unknown): value is WrongQuestionBookSummary {
    if (!value || typeof value !== 'object') return false
    const summary = value as Record<string, unknown>
    return Number.isSafeInteger(summary.pendingCount) && Number(summary.pendingCount) >= 0
      && Number.isSafeInteger(summary.resolvedCount) && Number(summary.resolvedCount) >= 0
      && (summary.nextWrongRef === null || isCanonicalNumericLearningRef(summary.nextWrongRef, 'wrong-question'))
      && typeof summary.nextWrongCoachingStarted === 'boolean'
      && (summary.nextWrongRef !== null || summary.nextWrongCoachingStarted === false)
  }

  private isValidItem(item: unknown): item is WrongQuestionBookLegacyItem {
    if (!item || typeof item !== 'object') return false
    const value = item as Record<string, unknown>
    return isCanonicalNumericLearningRef(value.wrongQuestionRef, 'wrong-question')
      && isCanonicalNumericLearningRef(value.questionRef, 'question')
      && (value.canCorrectOriginal === undefined || value.canCorrectOriginal === true && value.resolved === false)
      && this.isOptionalString(value.subject)
      && typeof value.title === 'string'
      && this.isOptionalString(value.questionType)
      && this.isOptionalString(value.sourceCourseName)
      && this.isOptionalString(value.sourceLessonTitle)
      && Array.isArray(value.knowledgePoints)
      && value.knowledgePoints.every(point => typeof point === 'string')
      && (value.knowledgePointStatus === undefined || ['matched', 'pending', 'missing'].includes(String(value.knowledgePointStatus)))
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

  private isValidLifecycleView(value: unknown): value is WrongQuestionLifecycleView {
    if (!value || typeof value !== 'object') return false
    const view = value as Record<string, unknown>
    return isCanonicalNumericLearningRef(view.wrongQuestionRef, 'wrong-question')
      && isCanonicalNumericLearningRef(view.questionRef, 'question')
      && Array.isArray(view.contentRefs)
      && view.contentRefs.length > 0
      && view.contentRefs.includes(view.questionRef)
      && new Set(view.contentRefs).size === view.contentRefs.length
      && view.contentRefs.every(ref => isCanonicalNumericLearningRef(ref, 'question') || isCanonicalNumericLearningRef(ref, 'lesson'))
      && Array.isArray(view.knowledgePointRefs)
      && new Set(view.knowledgePointRefs).size === view.knowledgePointRefs.length
      && view.knowledgePointRefs.every(ref => isCanonicalNumericLearningRef(ref, 'knowledge-point'))
      && ['pending', 'resolved'].includes(String(view.status))
      && Number.isSafeInteger(view.stateVersion) && Number(view.stateVersion) > 0
      && typeof view.sourceVersion === 'string' && /^[a-f0-9]{64}$/.test(view.sourceVersion)
      && Number.isSafeInteger(view.errorOccurrenceCount) && Number(view.errorOccurrenceCount) > 0
      && this.isCanonicalIsoDate(view.lastOccurredAt)
      && typeof view.title === 'string'
      && this.isOptionalString(view.subject)
      && this.isLifecycleQuestion(view.question)
      && ['submit_correction', 'none'].includes(String(view.action))
  }

  private isLifecycleQuestion(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false
    const question = value as Record<string, unknown>
    return typeof question.type === 'string' && question.type.length > 0
      && typeof question.stem === 'string' && question.stem.length > 0
      && Array.isArray(question.options)
      && question.options.every(option => this.isOption(option))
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
