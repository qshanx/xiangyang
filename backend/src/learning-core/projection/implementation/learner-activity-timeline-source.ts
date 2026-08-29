import type { LearningCalendarPolicy, LearningEvidenceReader, LearningEvidenceRecord } from '../../public/v1'
import { LearningCoreError } from '../../public/v1'
import type { LearnerActivityTimelineItem } from '../public/v1'

/**
 * #45 demo slice: only canonical evidence is read. It deliberately has no
 * activity identity, legacy StudyRecord fallback, detail, or calendar index.
 */
export class LearnerActivityTimelineSource {
  constructor(
    private readonly evidence: LearningEvidenceReader,
    private readonly calendar: LearningCalendarPolicy,
  ) {}

  async read(input: { learnerRef: `student:${number}`; occurredAt: string; filter: 'all' | 'practice'; limit: number }) {
    const behaviorTypes = input.filter === 'practice'
      ? ['practice_submitted', 'correction_completed', 'teachback_submitted', 'retest_submitted'] as const
      : ['tutor_answered', 'lesson_completed', 'practice_submitted', 'correction_completed', 'teachback_submitted', 'retest_submitted', 'task_completed', 'legacy_imported'] as const
    const result = await this.evidence.querySnapshot({ learnerRef: input.learnerRef, behaviorTypes: [...behaviorTypes], limit: input.limit })
    if (!Array.isArray(result.records) || result.records.length > input.limit) {
      throw new LearningCoreError('dependency_unavailable', '学习足迹事实数量无效')
    }
    const requestDay = await this.calendar.localDate({ learnerRef: input.learnerRef, occurredAt: input.occurredAt })
    if (!this.localDate(requestDay.localDate) || !this.timezone(requestDay.timezone)) throw new LearningCoreError('dependency_unavailable', '学习足迹日期策略无效')
    const items = await Promise.all(result.records.map(async record => {
      const day = await this.calendar.localDate({ learnerRef: input.learnerRef, occurredAt: record.occurredAt })
      if (!this.localDate(day.localDate) || day.timezone !== requestDay.timezone) throw new LearningCoreError('dependency_unavailable', '学习足迹日期策略不一致')
      return { ...this.item(record, input.learnerRef), localDate: day.localDate }
    }))
    return { timezone: requestDay.timezone, items }
  }

  private item(record: LearningEvidenceRecord, learnerRef: string): Omit<LearnerActivityTimelineItem, 'localDate'> {
    if (record.learnerRef !== learnerRef || !this.instant(record.occurredAt)) throw new LearningCoreError('dependency_unavailable', '学习足迹事实不一致')
    const base = { occurredAt: record.occurredAt, detailStatus: 'not_applicable' as const }
    if (record.behaviorType === 'tutor_answered' && record.source.type === 'learning_unit') return { ...base, kind: 'ai_learning', title: '完成一次 AI 学习交流', summary: '已记录学习交流' }
    if (record.behaviorType === 'lesson_completed' && record.source.type === 'lesson') {
      const minutes = record.result.durationMinutes
      if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 1440) throw new LearningCoreError('dependency_unavailable', '课时足迹时长无效')
      return { ...base, kind: 'lesson', title: '完成课时学习', summary: `已完成 ${minutes} 分钟学习` }
    }
    if (record.behaviorType === 'practice_submitted' && record.source.type === 'practice') return { ...base, kind: 'practice', title: '完成一次练习', summary: '已提交练习结果', detailStatus: 'summary_only' as const }
    if (record.behaviorType === 'correction_completed' && record.source.type === 'wrong_question') return { ...base, kind: 'correction', title: '完成一次订正', summary: '已记录订正结果' }
    if (record.behaviorType === 'teachback_submitted' && record.source.type === 'teachback') return { ...base, kind: 'teachback', title: '完成一次阐述', summary: '已提交本次阐述' }
    if (record.behaviorType === 'retest_submitted' && record.source.type === 'task') return { ...base, kind: 'retest', title: '完成一次复测', summary: '已提交本次复测' }
    if (record.behaviorType === 'task_completed' && record.source.type === 'task') return { ...base, kind: 'task', title: '完成一项学习任务', summary: '已记录任务完成' }
    if (record.behaviorType === 'legacy_imported' && record.source.type === 'legacy_import') return { ...base, kind: 'other', title: '历史学习记录', summary: '仅保留安全汇总' }
    throw new LearningCoreError('dependency_unavailable', '学习足迹事实类型无效')
  }

  private instant(value: unknown): value is string { const time = typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(time) && new Date(time).toISOString() === value }
  private localDate(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value }
  private timezone(value: unknown): value is string { return typeof value === 'string' && value.length > 0 && value.length <= 100 }
}
