import { BadRequestException, Body, Controller, Inject, Param, ParseIntPipe, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { LEARNING_UNIT, LearningCoreError, type LearningUnit } from '../learning-core/public/v1'
import { learningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { TeacherPaperUploadGuard } from './teacher-paper-upload.guard'
import { PaperAssessmentConfirmDto } from '../learning-core/adapters/http/paper-assessment-confirm.dto'
import { paperAssessmentContentHash, paperAssessmentUploadOptions } from '../learning-core/adapters/http/paper-assessment-upload'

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

  private requireTeacher(req: any) {
    if (!req.user?.roles?.includes('teacher')) throw new LearningCoreError('forbidden', '仅教师可代收或确认试卷')
  }
}
