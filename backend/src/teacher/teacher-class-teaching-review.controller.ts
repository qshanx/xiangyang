import { Body, Controller, Get, Header, HttpCode, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import { CLASS_TEACHING_REVIEW_API, LearningCoreError, type ClassTeachingReviewApi } from '../learning-core/public/v1'
import { learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('teacher')
@Controller('teacher/classes/:classId/teaching-reviews')
export class TeacherClassTeachingReviewController {
  constructor(@Inject(CLASS_TEACHING_REVIEW_API) private readonly reviews: ClassTeachingReviewApi) {}

  @Post()
  @HttpCode(202)
  @Header('Cache-Control', 'private, no-store')
  async generate(@Param('classId', ParseIntPipe) classId: number, @Body() body: unknown, @Req() req: any) {
    try {
      this.teacher(req)
      const input = this.body(body)
      return await this.reviews.generate({ actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, ...input, context: requiredLearningCoreCommandHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async latest(@Param('classId', ParseIntPipe) classId: number, @Query() query: unknown, @Req() req: any) {
    try { this.teacher(req); this.emptyQuery(query); return await this.reviews.latest({ actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, context: learningCoreHttpContext(req) }) } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  async history(@Param('classId', ParseIntPipe) classId: number, @Query() query: unknown, @Req() req: any) {
    try { this.teacher(req); this.emptyQuery(query); return await this.reviews.history({ actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, context: learningCoreHttpContext(req) }) } catch (error) { throwLearningCoreHttpException(error) }
  }

  private teacher(req: any) { if (!req.user?.roles?.includes('teacher') || req.user?.activeRole !== 'teacher') throw new LearningCoreError('forbidden', '仅当前教师身份可读取班级教学复盘') }
  private body(value: unknown): { startDate: string; endDate: string } { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_command', '班级复盘请求无效'); const body = value as Record<string, unknown>; if (Object.keys(body).length !== 2 || typeof body.startDate !== 'string' || typeof body.endDate !== 'string' || !date(body.startDate) || !date(body.endDate)) throw new LearningCoreError('invalid_command', '班级复盘请求无效'); return { startDate: body.startDate, endDate: body.endDate } }
  private emptyQuery(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value as object).length !== 0) throw new LearningCoreError('invalid_command', '班级复盘查询无效') }
}
function date(value: string) { return /^\d{4}-\d{2}-\d{2}$/.test(value) }
