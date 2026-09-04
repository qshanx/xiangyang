import { BadRequestException, Body, Controller, Get, Header, Param, ParseIntPipe, Post, Req, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { diskStorage } from 'multer'
import { existsSync, mkdirSync, unlinkSync } from 'node:fs'
import { extname, join } from 'node:path'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { StudentUploadedWrongQuestionService } from './student-uploaded-wrong-question.service'

const uploadDir = join(process.cwd(), 'uploads/wrong-question-intake')
if (!existsSync(uploadDir)) mkdirSync(uploadDir, { recursive: true })
const upload = FileInterceptor('file', {
  storage: diskStorage({ destination: uploadDir, filename: (_req, file, done) => done(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${extname(file.originalname)}`) }),
  limits: { files: 1, fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, done) => done(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
})

@ActiveRole('student')
@Controller('student')
export class StudentUploadedWrongQuestionController {
  constructor(private readonly uploads: StudentUploadedWrongQuestionService) {}

  @Post('wrong-question-uploads')
  @UseInterceptors(upload)
  @Header('Cache-Control', 'private, no-store')
  async recognize(@UploadedFile() file: Express.Multer.File, @Req() req: any) {
    if (!req.user?.roles?.includes('student') || !file) throw new BadRequestException('请上传一张清晰的 JPEG、PNG 或 WebP 题图')
    try { return await this.uploads.recognize(req.user.id, file) } finally { try { unlinkSync(file.path) } catch {} }
  }

  @Post('wrong-question-uploads/confirm')
  @Header('Cache-Control', 'private, no-store')
  confirm(@Body() body: unknown, @Req() req: any) { return this.uploads.confirm(req.user.id, body) }

  @Get('wrong-questions/:id/upload-training')
  @Header('Cache-Control', 'private, no-store')
  training(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.uploads.training(req.user.id, id) }

  @Post('wrong-questions/:id/upload-training')
  @Header('Cache-Control', 'private, no-store')
  submitTraining(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any) { return this.uploads.submitTraining(req.user.id, id, body) }
}
