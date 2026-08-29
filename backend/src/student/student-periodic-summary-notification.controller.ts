import { Controller, Get, Header, Inject, Param, Post, Query, Req } from '@nestjs/common'
import {
  LearningCoreError,
  PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS,
  type PeriodicSummaryStudentNotifications,
} from '../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { ListPeriodicSummaryStudentNotificationsDto, MarkPeriodicSummaryStudentNotificationReadParamsDto } from './dto/periodic-summary-student-notification.dto'

@ActiveRole('student')
@Controller('student/periodic-summary-notifications')
export class StudentPeriodicSummaryNotificationController {
  constructor(@Inject(PERIODIC_SUMMARY_STUDENT_NOTIFICATIONS) private readonly notifications: PeriodicSummaryStudentNotifications) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Query() query: ListPeriodicSummaryStudentNotificationsDto, @Req() req: any) {
    try {
      return await this.notifications.list({ learnerRef: this.learnerRef(req), ...(query.cursor ? { cursor: query.cursor } : {}) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post(':notificationRef/read')
  @Header('Cache-Control', 'private, no-store')
  async markRead(@Param() params: MarkPeriodicSummaryStudentNotificationReadParamsDto, @Req() req: any) {
    try {
      if (req?.body !== undefined) throw new LearningCoreError('invalid_command', '标记已读不接受请求体')
      return await this.notifications.markRead({ learnerRef: this.learnerRef(req), notificationRef: params.notificationRef })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private learnerRef(req: any): `student:${number}` {
    if (req?.user?.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id <= 0) {
      throw new LearningCoreError('forbidden', '仅学生可访问本人阶段总结提醒')
    }
    return `student:${req.user.id}`
  }
}
