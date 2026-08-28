import { Body, Controller, Get, Header, Inject, Param, ParseIntPipe, Post, Req } from '@nestjs/common'
import {
  INTERVENTION,
  LearningCoreError,
  type Intervention,
} from '../learning-core/public/v1'
import {
  requiredLearningCoreCommandHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { AddTeacherTaskPrivateNoteDto, CancelTeacherTaskPublicationDto } from './dto/teacher-task.dto'

/** #23 teacher-side Adapter. It maps only trusted identity, refs and DTOs. */
@ActiveRole('teacher')
@Controller('teacher')
export class TeacherTaskV2Controller {
  constructor(@Inject(INTERVENTION) private readonly intervention: Intervention) {}

  @Post('learning-task-publications/:publicationId/cancel')
  async cancel(
    @Param('publicationId', ParseIntPipe) publicationId: number,
    @Body() dto: CancelTeacherTaskPublicationDto,
    @Req() req: any,
  ) {
    try {
      if (req.user?.activeRole !== 'teacher') {
        throw new LearningCoreError('forbidden', '仅教师可取消学习任务发布')
      }
      return await this.intervention.dispatch({
        type: 'cancel_teacher_task_publication',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        publicationRef: `teacher-task-publication:${publicationId}`,
        reason: dto.reason,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('learning-task-publications/:publicationId/recovery')
  @Header('Cache-Control', 'private, no-store')
  async recovery(@Param('publicationId', ParseIntPipe) publicationId: number, @Req() req: any) {
    try {
      const actor = this.actor(req)
      return await this.intervention.progress({
        view: 'teacher_task_recovery', actor, publicationRef: `teacher-task-publication:${publicationId}`,
        context: { requestId: req.headers?.['x-request-id'] || `teacher-task-recovery:${publicationId}`, correlationId: req.headers?.['x-correlation-id'] || req.headers?.['x-request-id'] || `teacher-task-recovery:${publicationId}`, occurredAt: new Date().toISOString() },
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-task-publications/:publicationId/notes')
  async note(@Param('publicationId', ParseIntPipe) publicationId: number, @Body() dto: AddTeacherTaskPrivateNoteDto, @Req() req: any) {
    try {
      const actor = this.actor(req)
      return await this.intervention.dispatch({
        type: 'add_teacher_task_private_note', actor, publicationRef: `teacher-task-publication:${publicationId}`,
        message: dto.message, ...(dto.learnerId ? { learnerRef: `student:${dto.learnerId}` } : {}),
        ...(dto.supersedesNoteRef ? { supersedesNoteRef: dto.supersedesNoteRef } : {}), context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private actor(req: any): { actorId: `teacher:${number}`; role: 'teacher' } {
    if (req?.user?.activeRole !== 'teacher' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) throw new LearningCoreError('forbidden', '仅教师可访问教师任务')
    return { actorId: `teacher:${req.user.id}`, role: 'teacher' }
  }
}
