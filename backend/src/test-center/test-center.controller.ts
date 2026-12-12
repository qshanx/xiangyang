import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Query, Patch, Post, Req, Res, UploadedFiles, UseInterceptors } from '@nestjs/common'
import { FilesInterceptor } from '@nestjs/platform-express'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { TestCenterService } from './test-center.service'
import { StudentWrongQuestionAiAnalysisService } from '../student/student-wrong-question-ai-analysis.service'
import type { Response } from 'express'
const upload = () => FilesInterceptor('files', 20, { limits: { fileSize: 10 * 1024 * 1024, files: 20, fields: 3 } })

@ActiveRole('student')
@Controller('student/test-center/attempts/:attemptId/questions/:questionId/coach')
export class StudentTestCenterCoachController {
  constructor(private readonly tests: TestCenterService, private readonly coach: StudentWrongQuestionAiAnalysisService) {}

  @Header('Cache-Control', 'private, no-store')
  @Get()
  async context(@Req() req: any, @Param('attemptId', ParseUUIDPipe) attemptId: string, @Param('questionId', ParseUUIDPipe) questionId: string) {
    return (await this.tests.readCoachQuestion(req.user.id, attemptId, questionId)).context
  }

  @Header('Cache-Control', 'private, no-store')
  @Post()
  async explain(@Req() req: any, @Res({ passthrough: true }) res: Response,
    @Param('attemptId', ParseUUIDPipe) attemptId: string, @Param('questionId', ParseUUIDPipe) questionId: string) {
    const controller = new AbortController()
    const cancel = () => controller.abort()
    res.once('close', cancel)
    try {
      const { reference } = await this.tests.readCoachQuestion(req.user.id, attemptId, questionId)
      controller.signal.throwIfAborted()
      return await this.coach.explainPublishedTestQuestion(reference, controller.signal)
    } finally {
      res.off('close', cancel)
    }
  }
}

@ActiveRole('teacher')
@Controller('teacher/test-center')
export class TeacherTestCenterController {
  constructor(private readonly service: TestCenterService) {}
  @Header('Cache-Control', 'private, no-store')
  @Get('papers') papers(@Req() req: any) { return this.service.listPapers(req.user.id) }
  @Post('papers') create(@Req() req: any, @Body() body: unknown) { return this.service.createPaper(req.user.id, body) }
  @Header('Cache-Control', 'private, no-store')
  @Get('papers/:id') paper(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) { return this.service.readPaper(req.user.id, id) }
  @Patch('papers/:id') save(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.savePaper(req.user.id, id, body) }
  @Post('papers/:id/assets') @UseInterceptors(upload())
  upload(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body('kind') kind: string, @UploadedFiles() files: Express.Multer.File[]) { return this.service.upload(req.user.id, 'teacher', id, kind, files) }
  @Post('papers/:id/recognize') recognize(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.recognize(req.user.id, id, body) }
  @Post('papers/:id/crop') crop(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.crop(req.user.id, id, body) }
  @Post('papers/:id/confirm') confirm(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.confirm(req.user.id, id, body) }
  @Post('papers/:id/dispatch') dispatch(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.dispatch(req.user.id, id, body) }
  @Header('Cache-Control', 'private, no-store')
  @Get('classes') classes(@Req() req: any) { return this.service.classes(req.user.id) }
  @Header('Cache-Control', 'private, no-store')
  @Get('tasks') tasks(@Req() req: any) { return this.service.tasks(req.user.id, 'teacher') }
  @Patch('tasks/:id') task(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.taskAction(req.user.id, id, body) }
  @Header('Cache-Control', 'private, no-store')
  @Get('attempts/:id') attempt(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) { return this.service.readAttempt(req.user.id, 'teacher', id) }
  @Post('attempts/:id/grade') grade(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) { return this.service.grade(req.user.id, id) }
  @Post('attempts/:id/publish') publish(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.publish(req.user.id, id, body) }
  @Get('assets/:id/page') async page(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Query('page') page: string, @Res() res: Response) { const bytes = await this.service.assetPage(req.user.id, id, Number(page)); res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' }).send(bytes) }
  @Header('Cache-Control', 'private, no-store')
  @Get('assets/:id') async asset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) { const a = await this.service.asset(req.user.id, 'teacher', id); res.set({ 'Content-Type': a.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).send(Buffer.from(a.bytes)) }
}

@ActiveRole('student')
@Controller('student/test-center')
export class StudentTestCenterController {
  constructor(private readonly service: TestCenterService) {}
  @Header('Cache-Control', 'private, no-store')
  @Get('tasks') tasks(@Req() req: any) { return this.service.tasks(req.user.id, 'student') }
  @Header('Cache-Control', 'private, no-store')
  @Get('attempts/:id') attempt(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) { return this.service.readAttempt(req.user.id, 'student', id) }
  @Patch('attempts/:id') save(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.saveAnswers(req.user.id, id, body) }
  @Post('attempts/:id/submit') submit(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) { return this.service.saveAnswers(req.user.id, id, body, true) }
  @Post('attempts/:id/assets') @UseInterceptors(upload())
  upload(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @UploadedFiles() files: Express.Multer.File[]) { return this.service.upload(req.user.id, 'student', id, 'response', files) }
  @Header('Cache-Control', 'private, no-store')
  @Get('assets/:id') async asset(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) { const a = await this.service.asset(req.user.id, 'student', id); res.set({ 'Content-Type': a.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).send(Buffer.from(a.bytes)) }
}
