import { Controller, Get, Header, Inject, Param, Patch, Query, Req } from '@nestjs/common'
import { CLASS_TEACHING_REVIEW_TEACHER_NOTIFICATIONS, LEARNING_ACCESS, LearningCoreError, type ClassTeachingReviewTeacherNotifications, type LearningAccess } from '../learning-core/public/v1'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('teacher')
@Controller('teacher/teaching-review-notifications')
export class TeacherClassTeachingReviewNotificationController {
  constructor(
    @Inject(CLASS_TEACHING_REVIEW_TEACHER_NOTIFICATIONS) private readonly notifications: ClassTeachingReviewTeacherNotifications,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Query() query: unknown, @Req() req: any) {
    try {
      const teacherRef = this.teacher(req)
      return await this.notifications.listUnread({ teacherRef, allowedClassRefs: await this.allowedClassRefs(teacherRef, req), ...this.query(query) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch(':notificationId/read')
  @Header('Cache-Control', 'private, no-store')
  async markRead(@Param('notificationId') notificationId: string, @Req() req: any) {
    try {
      const teacherRef = this.teacher(req)
      if (req?.body !== undefined) throw new LearningCoreError('invalid_command', '标记已读不接受请求体')
      if (!/^class-teaching-review-notification:[a-f0-9]{48}$/.test(notificationId)) throw new LearningCoreError('invalid_command', '教师复盘提醒标识无效')
      try {
        return await this.notifications.markRead({ teacherRef, allowedClassRefs: await this.allowedClassRefs(teacherRef, req), notificationRef: notificationId })
      } catch (error) {
        if (error instanceof LearningCoreError && ['not_found', 'forbidden', 'access_revoked'].includes(error.code)) throw this.hidden()
        throw error
      }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private teacher(req: any): `teacher:${number}` {
    if (req?.user?.activeRole !== 'teacher' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) throw new LearningCoreError('forbidden', '仅当前教师身份可读取复盘提醒')
    return `teacher:${req.user.id}`
  }
  private async allowedClassRefs(teacherRef: `teacher:${number}`, req: any): Promise<`class:${number}`[]> {
    const authorized = await this.access.listAuthorizedClasses({ actor: { actorId: teacherRef, role: 'teacher' }, capability: 'teacher_class_context.read', context: learningCoreHttpContext(req) })
    if (!authorized || typeof authorized.auditRef !== 'string' || !authorized.auditRef.trim() || !Array.isArray(authorized.classes) || !authorized.classes.every(item => /^class:[1-9]\d*$/.test(item?.classRef))) {
      throw new LearningCoreError('dependency_unavailable', '教师复盘提醒授权结果无效')
    }
    return [...new Set(authorized.classes.map(item => item.classRef as `class:${number}`))].sort((left, right) => Number(left.slice(6)) - Number(right.slice(6)))
  }
  private query(value: unknown): { cursor?: string; limit?: number } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_command', '教师复盘提醒查询无效')
    const query = value as Record<string, unknown>
    if (!Object.keys(query).every(key => key === 'cursor' || key === 'limit')) throw new LearningCoreError('invalid_command', '教师复盘提醒查询无效')
    const cursor = query.cursor
    const limit = query.limit
    if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length === 0 || cursor.length > 500)) throw new LearningCoreError('invalid_command', '教师复盘提醒查询无效')
    if (limit !== undefined && (typeof limit !== 'string' || !/^[1-9]\d*$/.test(limit) || !Number.isSafeInteger(Number(limit)))) throw new LearningCoreError('invalid_command', '教师复盘提醒查询无效')
    return { ...(cursor !== undefined ? { cursor } : {}), ...(limit !== undefined ? { limit: Number(limit) } : {}) }
  }
  private hidden(): LearningCoreError { return new LearningCoreError('not_found', '教师复盘提醒不存在') }
}
