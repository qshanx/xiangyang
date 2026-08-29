import { Body, Controller, Get, Header, Inject, Param, ParseIntPipe, Patch, Query, Req } from '@nestjs/common'
import {
  COLLABORATION_REMINDER,
  LearningCoreError,
  type CollaborationReminder,
} from '../learning-core/public/v1'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import {
  learningCoreHttpContext,
  requiredLearningCoreCommandHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import {
  ListStudentCollaborationRemindersDto,
  ReplyStudentCollaborationReminderDto,
} from './dto/student-collaboration-reminder.dto'

@ActiveRole('student')
@Controller('student/collaboration-reminders')
export class StudentCollaborationReminderController {
  constructor(@Inject(COLLABORATION_REMINDER) private readonly reminders: CollaborationReminder) {}

  @Get('inbox')
  @Header('Cache-Control', 'private, no-store')
  async inbox(@Query() query: ListStudentCollaborationRemindersDto, @Req() req: any) {
    try {
      const actor = this.actor(req)
      return await this.reminders.listInbox({
        actor,
        learnerRef: `student:${req.user.id}`,
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Patch(':reminderId/receipt')
  async reply(
    @Param('reminderId', ParseIntPipe) reminderId: number,
    @Body() dto: ReplyStudentCollaborationReminderDto,
    @Req() req: any,
  ) {
    try {
      const actor = this.actor(req)
      return await this.reminders.reply({
        actor,
        learnerRef: `student:${req.user.id}`,
        reminderRef: this.reminderRef(reminderId),
        receipt: dto.receipt,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private actor(req: any): { actorId: `student:${number}`; role: 'student' } {
    if (req?.user?.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅当前学生角色可访问协作提醒')
    }
    return { actorId: `student:${req.user.id}`, role: 'student' }
  }

  private reminderRef(id: number): `collaboration-reminder:${number}` {
    if (!Number.isSafeInteger(id) || id < 1) throw new LearningCoreError('invalid_command', '协作提醒引用无效')
    return `collaboration-reminder:${id}`
  }
}
