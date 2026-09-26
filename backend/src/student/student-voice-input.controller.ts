import { BadRequestException, Body, Controller, Get, Header, Post, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { memoryStorage } from 'multer'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { StudentVoiceInputService } from './student-voice-input.service'

const audioUpload = FileInterceptor('audio', {
  storage: memoryStorage(),
  limits: { files: 1, fields: 2, fileSize: 10 * 1024 * 1024 },
})

@ActiveRole('student')
@Controller('student/voice-input')
export class StudentVoiceInputController {
  constructor(private readonly voiceInput: StudentVoiceInputService) {}

  @Get('availability')
  @Header('Cache-Control', 'private, no-store')
  availability(@Req() req: any) {
    this.assertStudent(req)
    return this.voiceInput.availability(req.user.id)
  }

  @Post('transcriptions')
  @UseInterceptors(audioUpload)
  @Header('Cache-Control', 'private, no-store')
  async transcribe(@UploadedFile() audio: Express.Multer.File, @Body() body: { surface?: unknown; contextId?: unknown }, @Req() req: any, @Res({ passthrough: true }) res: any) {
    this.assertStudent(req)
    const controller = new AbortController()
    const abort = () => controller.abort()
    const abortOnResponseClose = () => { if (!res.writableEnded) controller.abort() }
    req.once('aborted', abort)
    res.once('close', abortOnResponseClose)
    try {
      return await this.voiceInput.transcribe(req.user.id, { ...body, file: audio, signal: controller.signal })
    } finally {
      req.off('aborted', abort)
      res.off('close', abortOnResponseClose)
    }
  }

  private assertStudent(req: any) {
    if (!req.user?.roles?.includes('student') || req.user.activeRole !== 'student' || !Number.isSafeInteger(req.user.id)) {
      throw new BadRequestException('学生身份无效')
    }
  }
}
