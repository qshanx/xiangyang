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
  ListTeacherCollaborationRemindersDto,
  SendTeacherCollaborationReminderDto,
} from './dto/teacher-collaboration-reminder.dto'

@ActiveRole('teacher')
@Controller('teacher/students/:studentId/collaboration-reminders')
export class TeacherCollaborationReminderController {
  constructor(@Inject(COLLABORATION_REMINDER) private readonly reminders: CollaborationReminder) {}

  @Post('tasks/:taskId')
  async send(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: SendTeacherCollaborationReminderDto,
    @Req() req: any,
  ) {
    try {
      return await this.reminders.send({
        actor: this.actor(req),
        learnerRef: this.learnerRef(studentId),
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
    @Param('studentId', ParseIntPipe) studentId: number,
    @Query() query: ListTeacherCollaborationRemindersDto,
    @Req() req: any,
  ) {
    try {
      return await this.reminders.listOwnOutbox({
        actor: this.actor(req),
        learnerRef: this.learnerRef(studentId),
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
    @Param('studentId', ParseIntPipe) studentId: number,
    @Query() query: ListTeacherCollaborationRemindersDto,
    @Req() req: any,
  ) {
    try {
      return await this.reminders.listTimeline({
        actor: this.actor(req),
        learnerRef: this.learnerRef(studentId),
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private actor(req: any): { actorId: `teacher:${number}`; role: 'teacher' } {
    if (req?.user?.activeRole !== 'teacher' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅当前教师角色可访问协作提醒')
    }
    return { actorId: `teacher:${req.user.id}`, role: 'teacher' }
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
