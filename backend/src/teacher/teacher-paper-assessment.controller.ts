import { BadRequestException, Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { LEARNING_PROJECTION, LEARNING_UNIT, LearningCoreError, type LearningProjection, type LearningUnit } from '../learning-core/public/v1'
import { learningCoreCommandHttpContext, learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { TeacherPaperUploadGuard } from './teacher-paper-upload.guard'
import { PaperAssessmentConfirmDto } from '../learning-core/adapters/http/paper-assessment-confirm.dto'
import { paperAssessmentContentHash, paperAssessmentUploadOptions } from '../learning-core/adapters/http/paper-assessment-upload'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { PaperAssessmentReviewedSelectionDto } from '../learning-core/adapters/http/paper-assessment-reviewed-selection.dto'
import { PaperAssessmentCandidateReviewDto } from '../learning-core/adapters/http/paper-assessment-candidate-review.dto'
import { ReviewedWholePaperHandler } from '../learning-core/implementation/reviewed-whole-paper-handler'
import { ReviewedWholePaperAuthorizedReader } from '../learning-core/implementation/reviewed-whole-paper-authorized-reader'

type NoStoreResponse = { setHeader(name: string, value: string): void }

@ActiveRole('teacher')
@Controller('teacher')
export class TeacherPaperAssessmentController {
  constructor(
    @Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit,
    private readonly reviewedWholePaper: ReviewedWholePaperHandler,
    @Inject(LEARNING_PROJECTION) private readonly learningProjection: LearningProjection,
    private readonly reviewedWholePaperReader: ReviewedWholePaperAuthorizedReader,
  ) {}

  /**
   * Compatibility intake remains live until LearningAsset can issue a teacher
   * grant and stage bytes for this use case. The new scope seam is internal.
   */
  @Post('students/:studentId/lessons/:lessonId/paper-assessments') @UseGuards(TeacherPaperUploadGuard) @UseInterceptors(FileInterceptor('file', paperAssessmentUploadOptions))
  async upload(@Param('studentId', ParseIntPipe) studentId: number, @Param('lessonId', ParseIntPipe) lessonId: number, @UploadedFile() file: Express.Multer.File, @Body() body: unknown, @Req() req: any) {
    try {
      this.requireTeacher(req)
      if (!file) throw new BadRequestException('仅支持不超过 10MB 的 PDF、JPEG、PNG 或 WebP 试卷')
      const teacherScope = this.teacherScope(body)
      return await this.learningUnit.execute({ type: 'prepare_paper_assessment', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, learnerRef: `student:${studentId}`, context: learningCoreCommandHttpContext(req), unitRef: `lesson:${lessonId}`, upload: { storageKey: file.filename, fileName: file.originalname, mimeType: file.mimetype, contentHash: await paperAssessmentContentHash(file) }, source: 'teacher_collected_upload', ...(teacherScope ? { teacherScope } : {}) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/confirm')
  async confirm(@Param('attemptId', ParseIntPipe) attemptId: number, @Body() body: PaperAssessmentConfirmDto, @Req() req: any) {
    try {
      this.requireTeacher(req)
      return await this.learningUnit.execute({ type: 'confirm_paper_assessment', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, context: learningCoreCommandHttpContext(req), attemptRef: `paper-assessment:${attemptId}`, responses: (body.answers || []).map(answer => ({ questionRef: `question:${answer.questionId}`, answer: answer.answer })) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('whole-paper-assessments/:attemptRef/confirm')
  async confirmWholePaper(
    @Param('attemptRef') attemptRef: string,
    @Body() body: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      const result = await this.reviewedWholePaper.confirmPublication({
        actor: this.teacherActor(req),
        attemptRef: this.reviewedWholePaperAttemptRef(attemptRef),
        ...this.reviewedWholePaperConfirmation(body),
        context: requiredLearningCoreCommandHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('whole-paper-assessments/:attemptRef')
  async readWholePaper(
    @Param('attemptRef') attemptRef: string,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      const result = await this.reviewedWholePaperReader.readDraftProjection({
        actor: this.teacherActor(req),
        attemptRef: this.reviewedWholePaperAttemptRef(attemptRef),
        context: learningCoreHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  /**
   * The existing PaperAssessment owner re-proves the original operator and
   * current teacher scope before returning this sensitive OCR projection.
   */
  @Get('paper-assessments/:attemptId')
  async read(@Param('attemptId', ParseIntPipe) attemptId: number, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.read({
        view: 'paper_assessment', actor: this.teacherActor(req), attemptRef: `paper-assessment:${attemptId}`,
        context: learningCoreHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('paper-assessment-batches/:batchRef/results')
  async readBatchResults(
    @Param('batchRef') batchRef: string,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      this.requireEmptyBatchResultQuery(query)
      const result = await this.learningProjection.read({
        view: 'teacher_paper_batch_result',
        actor: this.teacherActor(req),
        batchRef: this.paperAssessmentBatchRef(batchRef),
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'teacher_paper_batch_result') {
        throw new LearningCoreError('invalid_state', '教师试卷批次结果投影无效')
      }
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/reviewed-selection')
  async selectReviewed(@Param('attemptId', ParseIntPipe) attemptId: number, @Body() body: PaperAssessmentReviewedSelectionDto, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.execute({
        type: 'select_reviewed_paper_assessment', actor: this.teacherActor(req), context: requiredLearningCoreCommandHttpContext(req),
        attemptRef: `paper-assessment:${attemptId}`,
        choices: (body.choices || []).map(choice => ({ candidateRef: choice.candidateRef, suggestionRef: choice.suggestionRef, answer: choice.answer })),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/reviewed-confirm')
  async confirmReviewed(@Param('attemptId', ParseIntPipe) attemptId: number, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.execute({
        type: 'confirm_reviewed_paper_assessment', actor: this.teacherActor(req), context: requiredLearningCoreCommandHttpContext(req),
        attemptRef: `paper-assessment:${attemptId}`,
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return { attemptRef: result.attemptRef, state: 'confirmed' as const, nextAction: 'view_learning_insight' as const }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('paper-assessments/:attemptId/candidates/:candidateRef/review')
  async reviewCandidate(@Param('attemptId', ParseIntPipe) attemptId: number, @Param('candidateRef') candidateRef: string, @Body() body: PaperAssessmentCandidateReviewDto, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.execute({
        type: 'review_paper_assessment_candidate', actor: this.teacherActor(req), context: requiredLearningCoreCommandHttpContext(req),
        attemptRef: `paper-assessment:${attemptId}`, candidateRef, expectedCandidateVersion: body.expectedCandidateVersion,
        text: body.text, ...(body.options ? { options: body.options.map(option => ({ label: option.label, content: option.content })) } : {}), answer: body.answer,
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private requireTeacher(req: any) {
    this.teacherActor(req)
  }

  private teacherActor(req: any): { actorId: `teacher:${number}`; role: 'teacher' } {
    if (req?.user?.activeRole !== 'teacher' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅当前教师身份可代收或确认试卷')
    }
    return { actorId: `teacher:${req.user.id}`, role: 'teacher' }
  }

  /** New UI supplies the class scope; a missing body remains legacy compatibility only. */
  private teacherScope(body: unknown): { classRef: `class:${number}` } | undefined {
    if (body === undefined || body === null || (typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length === 0)) return undefined
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new LearningCoreError('invalid_command', '教师试卷班级范围无效')
    const value = body as Record<string, unknown>
    if (Object.keys(value).length !== 1 || !Object.prototype.hasOwnProperty.call(value, 'classId')
      || !(typeof value.classId === 'string' || typeof value.classId === 'number') || !/^[1-9]\d*$/.test(String(value.classId))) {
      throw new LearningCoreError('invalid_command', '教师试卷班级范围无效')
    }
    const id = Number(value.classId)
    if (!Number.isSafeInteger(id)) throw new LearningCoreError('invalid_command', '教师试卷班级范围无效')
    return { classRef: `class:${id}` }
  }

  private reviewedWholePaperAttemptRef(value: unknown): `reviewed-whole-paper:${string}` {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) {
      throw new LearningCoreError('invalid_command', '整卷批改引用无效')
    }
    return `reviewed-whole-paper:${value}`
  }

  private paperAssessmentBatchRef(value: unknown): `paper-assessment-batch:${string}` {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      throw new LearningCoreError('invalid_command', '试卷批次引用无效')
    }
    return `paper-assessment-batch:${value.toLowerCase()}`
  }

  private requireEmptyBatchResultQuery(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 0) {
      throw new LearningCoreError('invalid_command', '试卷批次结果查询参数无效')
    }
  }

  private reviewedWholePaperConfirmation(body: unknown): { expectedAttemptVersion: number; expectedRevision: number } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new LearningCoreError('invalid_command', '整卷确认参数无效')
    }
    const value = body as Record<string, unknown>
    const keys = Object.keys(value)
    if (keys.length !== 2 || !keys.every(key => key === 'expectedAttemptVersion' || key === 'expectedRevision')
      || typeof value.expectedAttemptVersion !== 'number' || !Number.isSafeInteger(value.expectedAttemptVersion) || value.expectedAttemptVersion < 1
      || typeof value.expectedRevision !== 'number' || !Number.isSafeInteger(value.expectedRevision) || value.expectedRevision < 1) {
      throw new LearningCoreError('invalid_command', '整卷确认参数无效')
    }
    return { expectedAttemptVersion: value.expectedAttemptVersion, expectedRevision: value.expectedRevision }
  }
}
