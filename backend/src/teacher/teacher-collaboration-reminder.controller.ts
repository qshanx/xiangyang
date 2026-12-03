import { Body, Controller, Get, Header, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import { COLLABORATION_REMINDER, type CollaborationReminder } from '../learning-core/public/v1'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { CollaborationReminderSenderHttp } from '../common/collaboration-reminder-http'
import {
  ListTeacherCollaborationRemindersDto,
  SendTeacherCollaborationReminderDto,
} from './dto/teacher-collaboration-reminder.dto'

@ActiveRole('teacher')
@Controller('teacher/students/:studentId/collaboration-reminders')
export class TeacherCollaborationReminderController {
  private readonly sender: CollaborationReminderSenderHttp

  constructor(@Inject(COLLABORATION_REMINDER) reminders: CollaborationReminder) {
    this.sender = new CollaborationReminderSenderHttp(reminders, 'teacher')
  }

  @Post('tasks/:taskId')
  async send(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: SendTeacherCollaborationReminderDto,
    @Req() req: any,
  ) {
    return this.sender.send(studentId, taskId, dto, req)
  }

  @Get('outbox')
  @Header('Cache-Control', 'private, no-store')
  async outbox(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Query() query: ListTeacherCollaborationRemindersDto,
    @Req() req: any,
  ) {
    return this.sender.outbox(studentId, query, req)
  }

  @Get('timeline')
  @Header('Cache-Control', 'private, no-store')
  async timeline(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Query() query: ListTeacherCollaborationRemindersDto,
    @Req() req: any,
  ) {
    return this.sender.timeline(studentId, query, req)
  }
}
