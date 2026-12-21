import { Body, Controller, Get, Header, Headers, Param, ParseIntPipe, Post, Req, Res } from '@nestjs/common'
import type { Response } from 'express'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { StudentCoachImageService } from './student-coach-image.service'

@ActiveRole('student')
@Controller('student')
export class StudentCoachImageController {
  constructor(private readonly images: StudentCoachImageService) {}

  @Get('generated-images/availability')
  @Header('Cache-Control', 'private, no-store')
  availability() {
    return this.images.availability()
  }

  @Get('coach-illustrations/:reference')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async illustration(@Param('reference') reference: string, @Req() req: { user: { id: number } }, @Res() res: Response) {
    const image = await this.images.illustration(req.user.id, reference)
    if (image === 'pending') { res.status(202).end(); return }
    if (!image) { res.status(404).end(); return }
    res.type('image/png').send(image)
  }

  @Post('chat-sessions/:id/generated-images')
  generate(
    @Param('id', ParseIntPipe) id: number,
    @Body('prompt') prompt: unknown,
    @Headers('idempotency-key') requestId: string | undefined,
    @Req() req: { user: { id: number } },
  ) {
    return this.images.generate(req.user.id, id, prompt, requestId)
  }

  @Get('chat-sessions/:id/generated-images/:imageId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async read(
    @Param('id', ParseIntPipe) id: number,
    @Param('imageId') imageId: string,
    @Req() req: { user: { id: number } },
    @Res() res: Response,
  ) {
    const bytes = await this.images.read(req.user.id, id, imageId)
    res.type('image/png').send(bytes)
  }
}
