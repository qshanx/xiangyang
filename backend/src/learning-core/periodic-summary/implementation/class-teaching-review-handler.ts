import { createHash } from 'node:crypto'
import type { LearningAccess } from '../../access/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  ClassTeachingReview,
  ClassTeachingReviewQuery,
  ClassTeachingReviewReader,
} from '../public/v1/class-teaching-review.interface'
import type { PeriodicSummaryCalendarPolicy } from './periodic-summary-ports'
import type { ClassTeachingReviewSource } from './class-teaching-review-source'

export class ClassTeachingReviewHandler implements ClassTeachingReviewReader {
  constructor(
    private readonly calendar: PeriodicSummaryCalendarPolicy,
    private readonly access: LearningAccess,
    private readonly source: ClassTeachingReviewSource,
  ) {}

  async trigger(query: ClassTeachingReviewQuery): Promise<ClassTeachingReview> {
    return this.review(query)
  }

  async read(query: ClassTeachingReviewQuery): Promise<ClassTeachingReview> {
    return this.review(query)
  }

  private async review(query: ClassTeachingReviewQuery): Promise<ClassTeachingReview> {
    this.validate(query)
    const range = await this.calendar.normalizeClosedPeriod({
      selector: { type: 'range', startDate: query.startDate, endDate: query.endDate },
    })
    if (range.localDayCount > 366) {
      throw new LearningCoreError('invalid_command', '班级复盘范围必须已经结束且不超过 366 天')
    }
    const authorized = await this.access.listAuthorizedClasses({
      actor: { actorId: query.actor.actorId, role: 'teacher' },
      capability: 'teacher_class_context.read',
      context: query.context,
    })
    const teachingClass = authorized.classes.find(item => item.classRef === query.classRef)
    if (!teachingClass || teachingClass.accessScope.role !== 'head_teacher') {
      throw new LearningCoreError('forbidden', '班主任未获授权生成该班级复盘')
    }
    const input = await this.source.read({
      classRef: query.classRef,
      localStart: range.localStart,
      localEnd: range.localEnd,
      timezone: range.timezone,
    })
    if (!Number.isSafeInteger(input.rosterCount) || input.rosterCount < 0
      || !Number.isSafeInteger(input.coveredLearnerCount) || input.coveredLearnerCount < 0 || input.coveredLearnerCount > input.rosterCount
      || !Number.isSafeInteger(input.activityCount) || input.activityCount < 0) {
      throw new LearningCoreError('dependency_unavailable', '班级复盘输入暂时不可用')
    }
    const reviewRef = `class-teaching-review:${createHash('sha256')
      .update(`${query.classRef}:${range.localStart}:${range.localEnd}:${range.timezone}`)
      .digest('hex').slice(0, 24)}`
    return {
      reviewRef,
      classRef: query.classRef,
      className: teachingClass.displayName,
      localStart: range.localStart,
      localEnd: range.localEnd,
      timezone: range.timezone,
      status: 'completed',
      rosterCount: input.rosterCount,
      coveredLearnerCount: input.coveredLearnerCount,
      insufficientDataCount: input.rosterCount - input.coveredLearnerCount,
      activityCount: input.activityCount,
      accessAuditRef: authorized.auditRef,
    }
  }

  private validate(query: ClassTeachingReviewQuery) {
    if (query.actor.role !== 'teacher' || !/^teacher:[1-9]\d*$/.test(query.actor.actorId)
      || !/^class:[1-9]\d*$/.test(query.classRef) || !isDate(query.startDate) || !isDate(query.endDate)
      || !query.context.requestId.trim() || !query.context.correlationId.trim() || !isCanonicalIso(query.context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '班级教学复盘请求无效')
    }
  }
}

function isDate(value: string) { return /^\d{4}-\d{2}-\d{2}$/.test(value) }
function isCanonicalIso(value: string) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value }
