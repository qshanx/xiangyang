import type { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../../public/v1/errors'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type { ParentTeacherFeedbackNotification, ParentTeacherFeedbackNotificationReader } from '../../implementation/parent-teacher-feedback-notification-reader'

type FeedbackRow = { feedbackRef: string | null; deliveredAt: Date | null }

export class PrismaParentTeacherFeedbackNotificationReader implements ParentTeacherFeedbackNotificationReader {
  constructor(private readonly prisma: PrismaClient) {}
  async list(input: Parameters<ParentTeacherFeedbackNotificationReader['list']>[0]): Promise<ParentTeacherFeedbackNotification[]> {
    const learnerId = readCanonicalNumericLearningRef(input.learnerRef, 'student')
    const asOf = new Date(input.asOf)
    if (learnerId === null || !Number.isFinite(asOf.getTime()) || asOf.toISOString() !== input.asOf) throw new LearningCoreError('invalid_command', '教师反馈通知请求无效')
    try {
      const rows = await this.prisma.teacherTaskFeedback.findMany({ where: { learnerId, feedbackRef: { not: null }, deliveredAt: { not: null, lte: asOf } }, select: { feedbackRef: true, deliveredAt: true }, orderBy: [{ deliveredAt: 'desc' }, { id: 'desc' }] }) as FeedbackRow[]
      return rows.map(row => {
        if (!row.feedbackRef || !/^teacher-task-feedback:[A-Za-z0-9][A-Za-z0-9:_-]{0,158}$/.test(row.feedbackRef) || !row.deliveredAt) throw new LearningCoreError('dependency_unavailable', '教师反馈通知数据无效')
        const occurredAt = row.deliveredAt.toISOString()
        if (occurredAt > input.asOf) throw new LearningCoreError('dependency_unavailable', '教师反馈通知数据无效')
        return { sourceIdentity: row.feedbackRef, occurredAt }
      })
    } catch (error) { if (error instanceof LearningCoreError) throw error; throw new LearningCoreError('dependency_unavailable', '教师反馈通知暂不可用') }
  }
}
