import { BadRequestException, Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { LEARNING_UNIT, LearningCoreError, type LearningUnit } from '../learning-core/public/v1'
import { learningCoreCommandHttpContext, learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { StudentPaperUploadGuard } from './student-paper-upload.guard'
import { PaperAssessmentConfirmDto } from '../learning-core/adapters/http/paper-assessment-confirm.dto'
import { paperAssessmentStudentUploadOptions } from '../learning-core/adapters/http/paper-assessment-upload'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { PaperAssessmentReviewedSelectionDto } from '../learning-core/adapters/http/paper-assessment-reviewed-selection.dto'
import { PaperAssessmentCandidateReviewDto } from '../learning-core/adapters/http/paper-assessment-candidate-review.dto'
import { PrivateLearningAssetIngress } from '../learning-core/learning-asset/private-learning-asset-blob-store'
import { PAPER_INTAKE_ASSET_OWNER } from '../learning-core/learning-asset/learning-asset.nest-module'
import type { PaperIntakeAssetOwner } from '../learning-core/learning-asset/paper-intake-asset-owner'

type NoStoreResponse = { setHeader(name: string, value: string): void }

@ActiveRole('student')
@Controller('student')
export class StudentPaperAssessmentController {
  constructor(
    @Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit,
    private readonly assetIngress: PrivateLearningAssetIngress,
    @Inject(PAPER_INTAKE_ASSET_OWNER) private readonly paperIntakeAssets: PaperIntakeAssetOwner,
  ) {}

  @Post('lessons/:lessonId/paper-assessments') @UseGuards(StudentPaperUploadGuard) @UseInterceptors(FileInterceptor('file', paperAssessmentStudentUploadOptions))
  async upload(@Param('lessonId', ParseIntPipe) lessonId: number, @UploadedFile() file: Express.Multer.File, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    let transferred = false
    try {
      if (!file) throw new BadRequestException('仅支持不超过 10MB 的 PDF、JPEG、PNG 或 WebP 试卷')
      if (!Number.isSafeInteger(req.user?.id) || req.user.id < 1 || !req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生本人可上传试卷')
      }
      const actor = { actorId: `student:${req.user.id}`, role: 'student' as const }
      const context = requiredLearningCoreCommandHttpContext(req)
      const ingressRef = await this.assetIngress.receive(file.path)
      transferred = true
      const staged = await this.paperIntakeAssets.stagePaperIntake({
        actor, idempotencyKey: context.idempotencyKey, displayName: file.originalname, declaredMimeType: file.mimetype, ingressRef,
      })
      const result = await this.learningUnit.execute({ type: 'prepare_paper_assessment', actor, learnerRef: actor.actorId, context, unitRef: `lesson:${lessonId}`, upload: { assetRef: staged.assetRef }, source: 'student_self_upload' })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) {
      if (!transferred && file?.path) await this.assetIngress.discard(file.path).catch(() => undefined)
      throwLearningCoreHttpException(error)
    }
  }

  @Get('paper-assessments/:attemptId')
  async read(@Param('attemptId', ParseIntPipe) attemptId: number, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      if (!Number.isSafeInteger(req.user?.id) || req.user.id < 1 || !req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生本人可读取试卷识别结果')
      }
      const result = await this.learningUnit.read({
        view: 'paper_assessment',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        attemptRef: `paper-assessment:${attemptId}`,
        context: learningCoreHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/confirm')
  async confirm(@Param('attemptId', ParseIntPipe) attemptId: number, @Body() body: PaperAssessmentConfirmDto, @Req() req: any) {
    try {
      return await this.learningUnit.execute({ type: 'confirm_paper_assessment', actor: { actorId: `student:${req.user.id}`, role: 'student' }, context: learningCoreCommandHttpContext(req), attemptRef: `paper-assessment:${attemptId}`, responses: (body.answers || []).map(answer => ({ questionRef: `question:${answer.questionId}`, answer: answer.answer })) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/reviewed-selection')
  async selectReviewed(@Param('attemptId', ParseIntPipe) attemptId: number, @Body() body: PaperAssessmentReviewedSelectionDto, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.execute({
        type: 'select_reviewed_paper_assessment',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: requiredLearningCoreCommandHttpContext(req),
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
        type: 'confirm_reviewed_paper_assessment',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: requiredLearningCoreCommandHttpContext(req),
        attemptRef: `paper-assessment:${attemptId}`,
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('paper-assessments/:attemptId/candidates/:candidateRef/review')
  async reviewCandidate(@Param('attemptId', ParseIntPipe) attemptId: number, @Param('candidateRef') candidateRef: string, @Body() body: PaperAssessmentCandidateReviewDto, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.execute({
        type: 'review_paper_assessment_candidate',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: requiredLearningCoreCommandHttpContext(req),
        attemptRef: `paper-assessment:${attemptId}`,
        candidateRef,
        expectedCandidateVersion: body.expectedCandidateVersion,
        text: body.text,
        ...(body.options ? { options: body.options.map(option => ({ label: option.label, content: option.content })) } : {}),
        answer: body.answer,
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }
}
