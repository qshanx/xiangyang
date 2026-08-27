import { BadRequestException, Body, Controller, Inject, Param, ParseIntPipe, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { LEARNING_UNIT, type LearningUnit } from '../learning-core/public/v1'
import { learningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { StudentPaperUploadGuard } from './student-paper-upload.guard'
import { PaperAssessmentConfirmDto } from '../learning-core/adapters/http/paper-assessment-confirm.dto'
import { paperAssessmentContentHash, paperAssessmentUploadOptions } from '../learning-core/adapters/http/paper-assessment-upload'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

// This directory is deliberately outside Nest's public /uploads static root.

@ActiveRole('student')
@Controller('student')
export class StudentPaperAssessmentController {
  constructor(@Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit) {}

  @Post('lessons/:lessonId/paper-assessments') @UseGuards(StudentPaperUploadGuard) @UseInterceptors(FileInterceptor('file', paperAssessmentUploadOptions))
  async upload(@Param('lessonId', ParseIntPipe) lessonId: number, @UploadedFile() file: Express.Multer.File, @Req() req: any) {
    try {
      if (!file) throw new BadRequestException('仅支持不超过 10MB 的 PDF、JPEG、PNG 或 WebP 试卷')
      return await this.learningUnit.execute({ type: 'prepare_paper_assessment', actor: { actorId: `student:${req.user.id}`, role: 'student' }, learnerRef: `student:${req.user.id}`, context: learningCoreCommandHttpContext(req), unitRef: `lesson:${lessonId}`, upload: { storageKey: file.filename, fileName: file.originalname, mimeType: file.mimetype, contentHash: await paperAssessmentContentHash(file) }, source: 'student_self_upload' })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/confirm')
  async confirm(@Param('attemptId', ParseIntPipe) attemptId: number, @Body() body: PaperAssessmentConfirmDto, @Req() req: any) {
    try {
      return await this.learningUnit.execute({ type: 'confirm_paper_assessment', actor: { actorId: `student:${req.user.id}`, role: 'student' }, context: learningCoreCommandHttpContext(req), attemptRef: `paper-assessment:${attemptId}`, responses: (body.answers || []).map(answer => ({ questionRef: `question:${answer.questionId}`, answer: answer.answer })) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }
}
