import { Controller, Get, Header, Inject, Param, Query, Req } from '@nestjs/common'
import { LEARNING_PROJECTION, LearningCoreError, type LearningProjection } from '../learning-core/public/v1'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('teacher')
@Controller('teacher/teaching-review-jobs')
export class TeacherTeachingReviewJobController {
  constructor(@Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection) {}

  @Get(':jobId')
  @Header('Cache-Control', 'private, no-store')
  async read(@Param('jobId') jobId: string, @Query() query: unknown, @Req() req: any) {
    try {
      this.teacher(req)
      this.emptyQuery(query)
      const projection = await this.projection.read({ view: 'teacher_class_teaching_review_job', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, jobRef: jobRef(jobId), context: learningCoreHttpContext(req) })
      if (projection.view !== 'teacher_class_teaching_review_job') throw new LearningCoreError('invalid_state', '班级教学复盘投影无效')
      return projection.job
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private teacher(req: any) { if (!req.user?.roles?.includes('teacher') || req.user?.activeRole !== 'teacher') throw new LearningCoreError('forbidden', '仅当前教师身份可读取班级复盘任务') }
  private emptyQuery(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value as object).length !== 0) throw new LearningCoreError('invalid_command', '班级复盘查询无效') }
}

function jobRef(value: string) { if (!/^class-teaching-review-job:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new LearningCoreError('invalid_command', '班级复盘任务标识无效'); return value }
