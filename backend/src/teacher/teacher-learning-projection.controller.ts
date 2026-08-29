import { BadRequestException, Body, Controller, Get, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import {
  LEARNING_ACCESS,
  CLASS_TEACHING_REVIEW,
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningAccess,
  type ClassTeachingReviewReader,
  type LearningProjection,
  INTERVENTION,
  type Intervention,
} from '../learning-core/public/v1'
import {
  learningCoreCommandHttpContext,
  learningCoreHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { PublishTeacherTaskDto, SendTeacherTaskFeedbackDto } from './dto/teacher-task.dto'

@Controller('teacher')
export class TeacherLearningProjectionController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
    @Inject(INTERVENTION) private readonly intervention: Intervention,
    @Inject(CLASS_TEACHING_REVIEW) private readonly classTeachingReview?: ClassTeachingReviewReader,
  ) {}

  @Get('learning-students')
  async listAuthorizedLearners(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取学生学习清单')
      }
      return await this.access.listAuthorizedLearners({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        capability: 'learner_insight.read',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('authorized-classes')
  async listAuthorizedClasses(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取授权班级')
      }
      return await this.access.listAuthorizedClasses({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        capability: 'teacher_class_context.read',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('students/:studentId/learning-insight')
  async getStudentLearningInsight(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取学生学习画像')
      }
      return await this.projection.read({
        view: 'learner_insight',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        learnerRef: `student:${studentId}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('classes/:classId/learning-worklist')
  async getClassLearningWorklist(
    @Param('classId', ParseIntPipe) classId: number,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取班级学习工作清单')
      }
      return await this.projection.read({
        view: 'teacher_worklist',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('classes/:classId/teaching-review')
  async triggerClassTeachingReview(
    @Param('classId', ParseIntPipe) classId: number,
    @Body() body: { startDate?: string; endDate?: string },
    @Req() req: any,
  ) {
    try {
      this.requireTeacher(req)
      return await this.requireClassTeachingReview().trigger({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        startDate: body?.startDate ?? '',
        endDate: body?.endDate ?? '',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('classes/:classId/teaching-review')
  async getClassTeachingReview(
    @Param('classId', ParseIntPipe) classId: number,
    @Query() query: { startDate?: string; endDate?: string },
    @Req() req: any,
  ) {
    try {
      this.requireTeacher(req)
      return await this.requireClassTeachingReview().read({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        startDate: query?.startDate ?? '',
        endDate: query?.endDate ?? '',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('classes/:classId/learning-tasks')
  async publishTeacherTask(
    @Param('classId', ParseIntPipe) classId: number,
    @Body() dto: PublishTeacherTaskDto,
    @Req() req: any,
  ) {
    try {
      this.requireTeacher(req)
      const contentScope = this.readContentScope(dto)
      return await this.intervention.dispatch({
        type: 'assign',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        context: learningCoreCommandHttpContext(req),
        classRef: `class:${classId}`,
        ...(dto.learnerIds !== undefined ? { learnerRefs: dto.learnerIds.map(id => `student:${id}`) } : {}),
        title: dto.title,
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        taskType: dto.taskType,
        guidance: {
          reason: dto.reason,
          estimatedMinutes: dto.estimatedMinutes,
          completionCriteria: dto.completionCriteria,
          nextStep: dto.nextStep,
        },
        scheduledFor: dto.scheduledFor,
        ...(dto.dueAt !== undefined ? { dueAt: dto.dueAt } : {}),
        ...(contentScope ? { contentScope } : {}),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('learning-tasks/:taskId/feedback')
  async sendTeacherTaskFeedback(
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: SendTeacherTaskFeedbackDto,
    @Req() req: any,
  ) {
    try {
      this.requireTeacher(req)
      return await this.intervention.dispatch({
        type: 'send_teacher_task_feedback',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        context: learningCoreCommandHttpContext(req),
        taskRef: `daily-task:${taskId}`,
        message: dto.message,
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('classes/:classId/learning-tasks/worklist')
  async getTeacherTaskWorklist(
    @Param('classId', ParseIntPipe) classId: number,
    @Req() req: any,
    @Query() query: any = {},
  ) {
    try {
      this.requireTeacher(req)
      const parsed = this.readTeacherTaskWorklistQuery(query)
      const { contractVersion, limit } = parsed
      if (contractVersion === 2) req.res?.setHeader?.('Cache-Control', 'private, no-store')
      return await this.intervention.progress({
        view: 'teacher_task_worklist',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        ...(contractVersion === 2 ? {
          contractVersion: 2 as const,
          ...(parsed.bucket !== undefined ? { bucket: parsed.bucket } : {}),
          ...(parsed.cursor !== undefined ? { cursor: parsed.cursor } : {}),
          ...(limit !== undefined ? { limit } : {}),
        } : {}),
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private requireTeacher(req: any) {
    if (!req.user?.roles?.includes('teacher')) {
      throw new LearningCoreError('forbidden', '仅教师可管理班级学习任务')
    }
  }

  private requireClassTeachingReview(): ClassTeachingReviewReader {
    if (!this.classTeachingReview) throw new LearningCoreError('dependency_unavailable', '班级教学复盘暂时不可用')
    return this.classTeachingReview
  }

  private readTeacherTaskWorklistQuery(query: unknown): { contractVersion?: 2; bucket?: 'active' | 'needs_action' | 'ended'; cursor?: string; limit?: number } {
    if (!query || typeof query !== 'object' || Array.isArray(query)) throw new LearningCoreError('invalid_command', '教师任务清单查询无效')
    const input = query as Record<string, unknown>
    const allowed = new Set(['contract', 'bucket', 'cursor', 'limit'])
    if (Object.keys(input).some(key => !allowed.has(key) || Array.isArray(input[key]) || typeof input[key] !== 'string' || !(input[key] as string).trim())) {
      throw new LearningCoreError('invalid_command', '教师任务清单查询无效')
    }
    if (input.contract === undefined) {
      if (input.bucket !== undefined || input.cursor !== undefined || input.limit !== undefined) throw new LearningCoreError('invalid_command', '教师任务清单版本参数无效')
      return {}
    }
    if (input.contract !== 'v2') throw new LearningCoreError('invalid_command', '教师任务清单版本无效')
    if (input.bucket !== undefined && input.bucket !== 'active' && input.bucket !== 'needs_action' && input.bucket !== 'ended') throw new LearningCoreError('invalid_command', '教师任务清单筛选无效')
    const limit = input.limit === undefined ? undefined : Number(input.limit)
    if (limit !== undefined && (!/^[1-9]\d*$/.test(input.limit as string) || limit > 50)) throw new LearningCoreError('invalid_command', '教师任务清单分页无效')
    return { contractVersion: 2, ...(input.bucket ? { bucket: input.bucket as 'active' | 'needs_action' | 'ended' } : {}), ...(input.cursor ? { cursor: input.cursor as string } : {}), ...(limit ? { limit } : {}) }
  }

  private readContentScope(dto: PublishTeacherTaskDto) {
    if (dto.documentId === undefined) {
      if (dto.chapterId !== undefined || dto.sectionId !== undefined) {
        throw new BadRequestException('选择章节或小节时必须同时提供教材文档')
      }
      return undefined
    }
    return {
      documentRef: `document:${dto.documentId}`,
      ...(dto.chapterId !== undefined ? { chapterRef: `document-outline:${dto.chapterId}` } : {}),
      ...(dto.sectionId !== undefined ? { sectionRef: `document-section:${dto.sectionId}` } : {}),
    }
  }
}
