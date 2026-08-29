import { Body, Controller, Get, Header, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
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
  ListParentCollaborationRemindersDto,
  SendParentCollaborationReminderDto,
} from './dto/parent-collaboration-reminder.dto'

@ActiveRole('parent')
@Controller('parent/children/:childId/collaboration-reminders')
export class ParentCollaborationReminderController {
  constructor(@Inject(COLLABORATION_REMINDER) private readonly reminders: CollaborationReminder) {}

  @Post('tasks/:taskId')
  async send(
    @Param('childId', ParseIntPipe) childId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: SendParentCollaborationReminderDto,
    @Req() req: any,
  ) {
    try {
      return await this.reminders.send({
        actor: this.actor(req),
        learnerRef: this.learnerRef(childId),
        taskRef: this.taskRef(taskId),
        reminderType: dto.reminderType,
        body: dto.body,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('outbox')
  @Header('Cache-Control', 'private, no-store')
  async outbox(
    @Param('childId', ParseIntPipe) childId: number,
    @Query() query: ListParentCollaborationRemindersDto,
    @Req() req: any,
  ) {
    try {
      return await this.reminders.listOwnOutbox({
        actor: this.actor(req),
        learnerRef: this.learnerRef(childId),
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('timeline')
  @Header('Cache-Control', 'private, no-store')
  async timeline(
    @Param('childId', ParseIntPipe) childId: number,
    @Query() query: ListParentCollaborationRemindersDto,
    @Req() req: any,
  ) {
    try {
      return await this.reminders.listTimeline({
        actor: this.actor(req),
        learnerRef: this.learnerRef(childId),
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private actor(req: any): { actorId: `parent:${number}`; role: 'parent' } {
    if (req?.user?.activeRole !== 'parent' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅当前家长角色可访问协作提醒')
    }
    return { actorId: `parent:${req.user.id}`, role: 'parent' }
  }

  private learnerRef(id: number): `student:${number}` {
    if (!Number.isSafeInteger(id) || id < 1) throw new LearningCoreError('invalid_command', '学生引用无效')
    return `student:${id}`
  }

  private taskRef(id: number): `daily-task:${number}` {
    if (!Number.isSafeInteger(id) || id < 1) throw new LearningCoreError('invalid_command', '任务引用无效')
    return `daily-task:${id}`
  }
}
