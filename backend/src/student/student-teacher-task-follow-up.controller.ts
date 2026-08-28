import { Body, Controller, Get, Header, Inject, Param, Post, Req } from '@nestjs/common'
import {
  INTERVENTION,
  LearningCoreError,
  type AdvanceTeacherTaskFollowUpCommand,
  type Intervention,
} from '../learning-core/public/v1'
import {
  learningCoreCommandHttpContext,
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('student')
@Controller('student')
export class StudentTeacherTaskFollowUpController {
  constructor(@Inject(INTERVENTION) private readonly intervention: Intervention) {}

  @Get('teacher-task-follow-ups/:targetRef')
  @Header('Cache-Control', 'private, no-store')
  async read(@Param('targetRef') targetRef: string, @Req() req: any) {
    try {
      return await this.intervention.progress({
        view: 'teacher_task_follow_up', actor: this.actor(req), targetRef: this.target(targetRef), context: learningCoreHttpContext(req),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('teacher-task-follow-ups/:targetRef/knowledge-points/:knowledgePointRef/assessment')
  assessment(@Param('targetRef') targetRef: string, @Param('knowledgePointRef') knowledgePointRef: string, @Body() body: { expectedStateVersion?: unknown }, @Req() req: any) {
    return this.advance('submit_teacher_task_assessment', targetRef, knowledgePointRef, body, req)
  }

  @Post('teacher-task-follow-ups/:targetRef/knowledge-points/:knowledgePointRef/teachback')
  teachback(@Param('targetRef') targetRef: string, @Param('knowledgePointRef') knowledgePointRef: string, @Body() body: { expectedStateVersion?: unknown }, @Req() req: any) {
    return this.advance('submit_teacher_task_teachback', targetRef, knowledgePointRef, body, req)
  }

  @Post('teacher-task-follow-ups/:targetRef/knowledge-points/:knowledgePointRef/retest')
  retest(@Param('targetRef') targetRef: string, @Param('knowledgePointRef') knowledgePointRef: string, @Body() body: { expectedStateVersion?: unknown }, @Req() req: any) {
    return this.advance('submit_teacher_task_retest', targetRef, knowledgePointRef, body, req)
  }

  @Post('teacher-task-follow-ups/:targetRef/knowledge-points/:knowledgePointRef/restart')
  restart(@Param('targetRef') targetRef: string, @Param('knowledgePointRef') knowledgePointRef: string, @Body() body: { expectedStateVersion?: unknown }, @Req() req: any) {
    return this.advance('restart_teacher_task_follow_up', targetRef, knowledgePointRef, body, req)
  }

  private async advance(type: AdvanceTeacherTaskFollowUpCommand['type'], targetRef: string, knowledgePointRef: string, body: { expectedStateVersion?: unknown }, req: any) {
    try {
      const expectedStateVersion = body?.expectedStateVersion
      if (typeof expectedStateVersion !== 'number' || !Number.isSafeInteger(expectedStateVersion) || expectedStateVersion < 1) throw new LearningCoreError('invalid_command', '跟进状态版本无效')
      const stateVersion = expectedStateVersion
      return await this.intervention.dispatch({
        type, actor: this.actor(req), targetRef: this.target(targetRef), knowledgePointRef: this.knowledgePoint(knowledgePointRef), expectedStateVersion: stateVersion,
        context: learningCoreCommandHttpContext(req),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private actor(req: any): { actorId: `student:${number}`; role: 'student' } {
    if (req?.user?.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id <= 0) throw new LearningCoreError('forbidden', '仅学生可进行教师任务跟进')
    return { actorId: `student:${req.user.id}`, role: 'student' }
  }

  private target(value: string): string { if (!/^teacher-task-target:[A-Za-z0-9_-]{1,150}$/.test(value)) throw new LearningCoreError('invalid_command', '教师任务目标标识无效'); return value }
  private knowledgePoint(value: string): `knowledge-point:${number}` { if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new LearningCoreError('invalid_command', '知识点标识无效'); return `knowledge-point:${Number(value)}` }
}
