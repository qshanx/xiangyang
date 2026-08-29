import { Controller, Get, Header, Inject, Param, Query, Req } from '@nestjs/common'
import { CLASS_TEACHING_REVIEW_API, LearningCoreError, type ClassTeachingReviewApi } from '../learning-core/public/v1'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('teacher')
@Controller('teacher/teaching-review-jobs')
export class TeacherTeachingReviewJobController {
  constructor(@Inject(CLASS_TEACHING_REVIEW_API) private readonly reviews: ClassTeachingReviewApi) {}

  @Get(':jobId')
  @Header('Cache-Control', 'private, no-store')
  async read(@Param('jobId') jobId: string, @Query() query: unknown, @Req() req: any) {
    try {
      this.teacher(req)
      this.emptyQuery(query)
      return await this.reviews.readJob({ actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, jobRef: jobRef(jobId), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private teacher(req: any) { if (!req.user?.roles?.includes('teacher') || req.user?.activeRole !== 'teacher') throw new LearningCoreError('forbidden', '仅当前教师身份可读取班级复盘任务') }
  private emptyQuery(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value as object).length !== 0) throw new LearningCoreError('invalid_command', '班级复盘查询无效') }
}

function jobRef(value: string) { if (!/^class-teaching-review-job:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new LearningCoreError('invalid_command', '班级复盘任务标识无效'); return value }
