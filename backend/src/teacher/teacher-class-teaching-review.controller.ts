import { Body, Controller, Get, Header, HttpCode, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import { CLASS_TEACHING_REVIEW_API, LEARNING_PROJECTION, LearningCoreError, type ClassTeachingReviewApi, type LearningProjection } from '../learning-core/public/v1'
import { learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@ActiveRole('teacher')
@Controller('teacher/classes/:classId/teaching-reviews')
export class TeacherClassTeachingReviewController {
  constructor(
    @Inject(CLASS_TEACHING_REVIEW_API) private readonly reviews: ClassTeachingReviewApi,
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
  ) {}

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
    try {
      this.teacher(req); this.emptyQuery(query)
      const projection = await this.projection.read({ view: 'teacher_class_teaching_review_latest', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, context: learningCoreHttpContext(req) })
      if (projection.view !== 'teacher_class_teaching_review_latest') throw new LearningCoreError('invalid_state', '班级教学复盘投影无效')
      return projection.review
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  async history(@Param('classId', ParseIntPipe) classId: number, @Query() query: unknown, @Req() req: any) {
    try {
      this.teacher(req); this.emptyQuery(query)
      const projection = await this.projection.read({ view: 'teacher_class_teaching_review_history', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, context: learningCoreHttpContext(req) })
      if (projection.view !== 'teacher_class_teaching_review_history') throw new LearningCoreError('invalid_state', '班级教学复盘投影无效')
      return projection.reviews
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('period')
  @Header('Cache-Control', 'private, no-store')
  async period(@Param('classId', ParseIntPipe) classId: number, @Query() query: unknown, @Req() req: any) {
    try {
      this.teacher(req)
      return await this.reviews.readPeriod({ actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, selector: this.periodQuery(query), context: learningCoreHttpContext(req) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get(':reviewId')
  @Header('Cache-Control', 'private, no-store')
  async detail(@Param('classId', ParseIntPipe) classId: number, @Param('reviewId') reviewId: string, @Query() query: unknown, @Req() req: any) {
    try {
      this.teacher(req); this.emptyQuery(query)
      const projection = await this.projection.read({ view: 'teacher_class_teaching_review_detail', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, reviewRef: reviewRef(reviewId), context: learningCoreHttpContext(req) })
      if (projection.view !== 'teacher_class_teaching_review_detail') throw new LearningCoreError('invalid_state', '班级教学复盘投影无效')
      return projection.review
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get(':reviewId/revisions')
  @Header('Cache-Control', 'private, no-store')
  async revisions(@Param('classId', ParseIntPipe) classId: number, @Param('reviewId') reviewId: string, @Query() query: unknown, @Req() req: any) {
    try {
      this.teacher(req); this.emptyQuery(query)
      const projection = await this.projection.read({ view: 'teacher_class_teaching_review_revisions', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, classRef: `class:${classId}`, reviewRef: reviewRef(reviewId), context: learningCoreHttpContext(req) })
      if (projection.view !== 'teacher_class_teaching_review_revisions') throw new LearningCoreError('invalid_state', '班级教学复盘投影无效')
      return projection.reviews
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private teacher(req: any) { if (req?.user?.activeRole !== 'teacher' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) throw new LearningCoreError('forbidden', '仅当前教师身份可读取班级教学复盘') }
  private body(value: unknown): { selector: { type: 'week'; anchorDate: string } | { type: 'month'; yearMonth: string } | { type: 'stage'; startDate: string; endDate: string } } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_command', '班级复盘请求无效')
    const body = value as Record<string, unknown>
    if (sameKeys(body, ['type', 'anchorDate']) && body.type === 'week' && date(body.anchorDate)) return { selector: { type: 'week', anchorDate: body.anchorDate } }
    if (sameKeys(body, ['type', 'yearMonth']) && body.type === 'month' && typeof body.yearMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(body.yearMonth)) return { selector: { type: 'month', yearMonth: body.yearMonth } }
    if (sameKeys(body, ['type', 'startDate', 'endDate']) && body.type === 'stage' && date(body.startDate) && date(body.endDate)) return { selector: { type: 'stage', startDate: body.startDate, endDate: body.endDate } }
    throw new LearningCoreError('invalid_command', '班级复盘请求无效')
  }
  private emptyQuery(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value as object).length !== 0) throw new LearningCoreError('invalid_command', '班级复盘查询无效') }
  private periodQuery(value: unknown): { type: 'week'; anchorDate: string } | { type: 'month'; yearMonth: string } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new LearningCoreError('invalid_command', '班级复盘周期查询无效')
    const query = value as Record<string, unknown>
    if (sameKeys(query, ['type', 'anchorDate']) && query.type === 'week' && date(query.anchorDate)) return { type: 'week', anchorDate: query.anchorDate }
    if (sameKeys(query, ['type', 'yearMonth']) && query.type === 'month' && typeof query.yearMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.yearMonth)) return { type: 'month', yearMonth: query.yearMonth }
    throw new LearningCoreError('invalid_command', '班级复盘周期查询无效')
  }
}
function date(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) }
function sameKeys(value: Record<string, unknown>, keys: string[]) { return Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key)) }
function reviewRef(value: string) { if (!/^class-teaching-review:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new LearningCoreError('invalid_command', '班级复盘标识无效'); return value }
