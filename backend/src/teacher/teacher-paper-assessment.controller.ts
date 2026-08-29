import { BadRequestException, Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { LEARNING_UNIT, LearningCoreError, type LearningUnit } from '../learning-core/public/v1'
import { learningCoreCommandHttpContext, learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { TeacherPaperUploadGuard } from './teacher-paper-upload.guard'
import { PaperAssessmentConfirmDto } from '../learning-core/adapters/http/paper-assessment-confirm.dto'
import { paperAssessmentContentHash, paperAssessmentUploadOptions } from '../learning-core/adapters/http/paper-assessment-upload'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { PaperAssessmentReviewedSelectionDto } from '../learning-core/adapters/http/paper-assessment-reviewed-selection.dto'
import { PaperAssessmentCandidateReviewDto } from '../learning-core/adapters/http/paper-assessment-candidate-review.dto'

type NoStoreResponse = { setHeader(name: string, value: string): void }

@ActiveRole('teacher')
@Controller('teacher')
export class TeacherPaperAssessmentController {
  constructor(@Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit) {}

  /**
   * Compatibility intake remains live until LearningAsset can issue a teacher
   * grant and stage bytes for this use case. The new scope seam is internal.
   */
  @Post('students/:studentId/lessons/:lessonId/paper-assessments') @UseGuards(TeacherPaperUploadGuard) @UseInterceptors(FileInterceptor('file', paperAssessmentUploadOptions))
  async upload(@Param('studentId', ParseIntPipe) studentId: number, @Param('lessonId', ParseIntPipe) lessonId: number, @UploadedFile() file: Express.Multer.File, @Req() req: any) {
    try {
      this.requireTeacher(req)
      if (!file) throw new BadRequestException('仅支持不超过 10MB 的 PDF、JPEG、PNG 或 WebP 试卷')
      return await this.learningUnit.execute({ type: 'prepare_paper_assessment', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, learnerRef: `student:${studentId}`, context: learningCoreCommandHttpContext(req), unitRef: `lesson:${lessonId}`, upload: { storageKey: file.filename, fileName: file.originalname, mimeType: file.mimetype, contentHash: await paperAssessmentContentHash(file) }, source: 'teacher_collected_upload' })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/confirm')
  async confirm(@Param('attemptId', ParseIntPipe) attemptId: number, @Body() body: PaperAssessmentConfirmDto, @Req() req: any) {
    try {
      this.requireTeacher(req)
      return await this.learningUnit.execute({ type: 'confirm_paper_assessment', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, context: learningCoreCommandHttpContext(req), attemptRef: `paper-assessment:${attemptId}`, responses: (body.answers || []).map(answer => ({ questionRef: `question:${answer.questionId}`, answer: answer.answer })) })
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
}
