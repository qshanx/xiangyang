import type { LearningEvidence, LearningEvidenceRecord } from '../evidence/public/v1'
import { LearningCoreError, type SpacedRetestQuestionsProjection, type SpacedRetestQuestionsQuery } from '../public/v1'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import type { SpacedRetestQuestionReader, SpacedRetestQuestionSource } from './ports'

/** 复测题目读侧复用已经排程的因果链，而不是从整课题库随意抽题。 */
export class SpacedRetestQuestionHandler implements SpacedRetestQuestionReader {
  constructor(
    private readonly evidence: LearningEvidence,
    private readonly source: SpacedRetestQuestionSource,
  ) {}

  async read(query: SpacedRetestQuestionsQuery): Promise<SpacedRetestQuestionsProjection> {
    this.validate(query)
    await this.source.assertPendingTask({
      learnerRef: query.actor.actorId,
      taskRef: query.taskRef,
      cycleRef: query.cycleRef,
    })
    const schedule = await this.readSchedule(query)
    this.assertWindow(query.context.occurredAt, schedule)
    const initialMasteryRef = (schedule.evidence?.refs || []).find(ref => (
      isCanonicalNumericLearningRef(ref, 'learning-evidence')
    ))
    if (!initialMasteryRef || schedule.causationId !== initialMasteryRef) {
      throw new LearningCoreError('invalid_state', '复测任务缺少可信的初步掌握因果链')
    }
    const mastery = await this.findInitialMastery(query, schedule, initialMasteryRef)
    const questionRefs = await this.readCycleQuestions(query, mastery)
    const questions = await this.source.loadQuestions({
      lessonRef: query.lessonRef,
      questionRefs,
      knowledgePointRefs: mastery.knowledgePointRefs,
    })
    if (questions.length !== 3 || new Set(questions.map(question => question.questionRef)).size !== 3) {
      throw new LearningCoreError('invalid_state', '本轮复测必须有恰好 3 道有效题目')
    }
    return {
      view: 'spaced_retest_questions', lessonRef: query.lessonRef,
      taskRef: query.taskRef, cycleRef: query.cycleRef, questions,
    }
  }

  private validate(query: SpacedRetestQuestionsQuery): void {
    if (query.actor.role !== 'student' || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以读取间隔复测')
    }
    if (!isCanonicalNumericLearningRef(query.lessonRef, 'lesson')
      || !isCanonicalNumericLearningRef(query.taskRef, 'daily-task')
      || !isCanonicalNumericLearningRef(query.cycleRef, 'learning-evidence')
      || !query.context.requestId.trim() || !query.context.correlationId.trim()
      || !Number.isFinite(Date.parse(query.context.occurredAt))) {
      throw new LearningCoreError('invalid_command', '间隔复测读取参数无效')
    }
  }

  private async readSchedule(query: SpacedRetestQuestionsQuery) {
    const schedules = await this.evidence.query({
      learnerRef: query.actor.actorId, behaviorTypes: ['retest_scheduled'],
      sourceRef: query.taskRef, limit: 2,
    })
    const schedule = schedules.records[0]
    if (!schedule || schedules.records.length !== 1 || schedule.behaviorType !== 'retest_scheduled'
      || !schedule.contentRefs.includes(query.lessonRef)) {
      throw new LearningCoreError('invalid_state', '当前任务未绑定该课时的初步掌握证据')
    }
    return schedule
  }

  private async findInitialMastery(
    query: SpacedRetestQuestionsQuery,
    schedule: LearningEvidenceRecord & { behaviorType: 'retest_scheduled' },
    evidenceRef: string,
  ) {
    let cursor: string | undefined
    do {
      const page = await this.evidence.query({ learnerRef: query.actor.actorId, behaviorTypes: ['teachback_submitted'], limit: 100, ...(cursor ? { cursor } : {}) })
      const record = page.records.find(item => item.evidenceRef === evidenceRef)
      if (record && record.behaviorType === 'teachback_submitted'
        && record.result.status === 'completed' && record.result.correct && record.result.score === 100
        && record.contentRefs.includes(query.lessonRef)
        && record.correlationId === schedule.correlationId
        && record.knowledgePointRefs.length > 0) return record
      cursor = page.nextCursor
    } while (cursor)
    throw new LearningCoreError('invalid_state', '复测任务未关联有效的初步掌握')
  }

  private async readCycleQuestions(
    query: SpacedRetestQuestionsQuery,
    mastery: LearningEvidenceRecord & { behaviorType: 'teachback_submitted' },
  ): Promise<string[]> {
    const assessmentRef = (mastery.evidence?.refs || []).find(ref => ref.startsWith('micro-assessment:'))
    if (!assessmentRef) throw new LearningCoreError('invalid_state', '初步掌握缺少三题微测证据')
    const records = await this.evidence.query({
      learnerRef: query.actor.actorId, behaviorTypes: ['practice_submitted'], sourceRef: assessmentRef, limit: 10,
    })
    const assessment = records.records.find(record => record.behaviorType === 'practice_submitted'
      && record.correlationId === mastery.correlationId && record.contentRefs.includes(query.lessonRef)
      && record.result.status === 'completed' && record.result.correct && record.result.score === 100
      && this.sameRefs(record.knowledgePointRefs, mastery.knowledgePointRefs))
    const questionRefs = (assessment?.evidence?.refs || []).filter(ref => isCanonicalNumericLearningRef(ref, 'question'))
    if (!assessment || questionRefs.length !== 3 || new Set(questionRefs).size !== 3) {
      throw new LearningCoreError('invalid_state', '初步掌握未关联同轮 3/3 微测')
    }
    return questionRefs
  }

  private assertWindow(occurredAt: string, schedule: LearningEvidenceRecord & { behaviorType: 'retest_scheduled' }): void {
    const timestamp = Date.parse(occurredAt)
    if (timestamp < Date.parse(schedule.result.earliestAt) || timestamp > Date.parse(schedule.result.latestAt)) {
      throw new LearningCoreError('invalid_state', '间隔复测只能在初步掌握后的第 3 至第 7 天读取')
    }
  }

  private sameRefs(left: string[], right: string[]): boolean {
    return left.length === right.length && new Set(left).size === left.length
      && new Set(right).size === right.length && left.every(ref => right.includes(ref))
  }
}
