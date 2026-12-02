import { Body, Controller, Get, Header, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import { COLLABORATION_REMINDER, type CollaborationReminder } from '../learning-core/public/v1'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { CollaborationReminderSenderHttp } from '../common/collaboration-reminder-http'
import {
  ListParentCollaborationRemindersDto,
  SendParentCollaborationReminderDto,
} from './dto/parent-collaboration-reminder.dto'

@ActiveRole('parent')
@Controller('parent/children/:childId/collaboration-reminders')
export class ParentCollaborationReminderController {
  private readonly sender: CollaborationReminderSenderHttp

  constructor(@Inject(COLLABORATION_REMINDER) reminders: CollaborationReminder) {
    this.sender = new CollaborationReminderSenderHttp(reminders, 'parent')
  }

  @Post('tasks/:taskId')
  async send(
    @Param('childId', ParseIntPipe) childId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: SendParentCollaborationReminderDto,
    @Req() req: any,
  ) {
    return this.sender.send(childId, taskId, dto, req)
  }

  @Get('outbox')
  @Header('Cache-Control', 'private, no-store')
  async outbox(
    @Param('childId', ParseIntPipe) childId: number,
    @Query() query: ListParentCollaborationRemindersDto,
    @Req() req: any,
  ) {
    return this.sender.outbox(childId, query, req)
  }

  @Get('timeline')
  @Header('Cache-Control', 'private, no-store')
  async timeline(
    @Param('childId', ParseIntPipe) childId: number,
    @Query() query: ListParentCollaborationRemindersDto,
    @Req() req: any,
  ) {
    return this.sender.timeline(childId, query, req)
  }
}
