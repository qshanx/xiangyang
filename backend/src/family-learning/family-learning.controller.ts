import { Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common'
import {
  INTERVENTION,
  LearningCoreError,
  type Intervention,
  type ParentSupportReply,
  type ParentSupportShortcut,
} from '../learning-core/public/v1'
import {
  learningCoreCommandHttpContext,
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { FamilyLearningService } from './family-learning.service'

@Controller('parent')
export class ParentLearningController {
  constructor(
    private readonly service: FamilyLearningService,
    @Inject(INTERVENTION) private readonly intervention: Intervention,
  ) {}

  @Get('children')
  getChildren(@Req() req: any) { return this.service.getChildren(req.user.id) }

  @Get('children/:childId/learning-overview')
  getOverview(@Param('childId', ParseIntPipe) childId: number, @Req() req: any) {
    return this.service.getOverview(req.user.id, childId)
  }

  @Post('children/:childId/tasks/:taskId/reminders')
  async sendReminder(
    @Param('childId', ParseIntPipe) childId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() body: { shortcut: string; message?: string },
    @Req() req: any,
  ) {
    try {
      this.assertRole(req, 'parent')
      return await this.intervention.dispatch({
        type: 'send_parent_support',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        learnerRef: `student:${childId}`,
        taskRef: `daily-task:${taskId}`,
        shortcut: body.shortcut as ParentSupportShortcut,
        ...(body.message === undefined ? {} : { message: body.message }),
        context: learningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('reminders')
  async getReminders(@Req() req: any) {
    try {
      this.assertRole(req, 'parent')
      return await this.intervention.progress({
        view: 'parent_support_outbox',
        actor: { actorId: `parent:${req.user.id}`, role: 'parent' },
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private assertRole(req: any, role: 'parent') {
    if (!req.user?.roles?.includes(role)) {
      throw new LearningCoreError('forbidden', '仅家长可操作家庭学习提醒')
    }
  }
}

@Controller('student')
export class StudentLearningReminderController {
  constructor(@Inject(INTERVENTION) private readonly intervention: Intervention) {}

  @Get('learning-reminders')
  async getReminders(@Req() req: any) {
    try {
      this.assertRole(req)
      return await this.intervention.progress({
        view: 'learner_support_inbox',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Patch('learning-reminders/:id/reply')
  async reply(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { reply: string },
    @Req() req: any,
  ) {
    try {
      this.assertRole(req)
      return await this.intervention.dispatch({
        type: 'reply_parent_support',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        supportRef: `learning-reminder:${id}`,
        reply: body.reply as ParentSupportReply,
        context: learningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private assertRole(req: any) {
    if (!req.user?.roles?.includes('student')) {
      throw new LearningCoreError('forbidden', '仅学生可回复家庭学习提醒')
    }
  }
}
