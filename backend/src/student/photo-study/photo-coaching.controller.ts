import { BadRequestException, Body, Controller, Get, Header, HttpException, Param, ParseIntPipe, Post, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import type { Response } from 'express'
import { randomUUID } from 'node:crypto'
import { ActiveRole } from '../../auth/decorators/active-role.decorator'
import { PhotoReplyRejected, QuestionCoachingService } from '../question-coaching/question-coaching.service'
import { PhotoStudyService } from './photo-study.service'
import { latencyTrace, messageKind, WrongQuestionLatency } from '../wrong-question-latency'
import { MAX_SOURCE_IMAGE_BYTES } from '../wrong-question-source-image'

const target = (id: string) => ({ kind: 'photo-session' as const, id })
const upload = FileInterceptor('file', { limits: { files: 1, fileSize: MAX_SOURCE_IMAGE_BYTES }, fileFilter: (_req, file, done) => done(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) })

@ActiveRole('student')
@Controller('student/photo-study')
export class PhotoCoachingController {
  constructor(private readonly photos: PhotoStudyService, private readonly common: QuestionCoachingService) {}

  @Post('candidates/:id/teacher')
  @Header('Cache-Control', 'private, no-store')
  start(@Param('id') id: string, @Req() req: any, @Body() body: any) { return this.photos.startTeaching(req.user.id, id, body?.requestId, body?.expectedRevision, body?.expectedBatchRevision, body?.useRecognizedSource === true) }

  @Get('sessions/:id/coaching')
  @Header('Cache-Control', 'private, no-store')
  coaching(@Param('id') id: string, @Req() req: any) { return this.common.coaching(req.user.id, target(id)) }

  @Get('sessions/:id/coaching/history')
  @Header('Cache-Control', 'private, no-store')
  history(@Param('id') id: string, @Req() req: any) { return this.common.learningHistory(req.user.id, target(id)) }

  @Post('sessions/:id/coaching/map')
  @Header('Cache-Control', 'private, no-store')
  map(@Param('id') id: string, @Req() req: any) { return this.common.prepareLearningMap(req.user.id, target(id)) }

  @Post('sessions/:id/coaching/map/diagram')
  @Header('Cache-Control', 'private, no-store')
  diagram(@Param('id') id: string, @Req() req: any) { return this.common.prepareLearningMapDiagram(req.user.id, target(id)) }

  @Post('sessions/:id/coaching/action')
  @Header('Cache-Control', 'private, no-store')
  async action(@Param('id') id: string, @Req() req: any, @Body() body: any) {
    if (body?.action !== 'dialogue_chat') return this.common.learningAction(req.user.id, target(id), body)
    const observation = new WrongQuestionLatency(latencyTrace(body?.traceId) ? body.traceId : randomUUID(), 'practice', messageKind(body?.message))
    let outcome: 'success' | 'failed' = 'failed'
    try {
      const result = await this.common.learningAction(req.user.id, target(id), body, { signal: new AbortController().signal, observation, onDelta() {} })
      observation.mark('firstDeltaMs')
      outcome = 'success'
      return result
    } finally {
      this.photos.recordConversationLatency({ operation: 'photo_server_chat', modelCode: String(observation.context.messageKind), provider: 'internal', route: 'provider_default', streaming: false, outcome, elapsedMs: observation.elapsed(), firstContentMs: observation.times.firstDeltaMs ?? null, details: { ...observation.details(), sessionId: id } })
    }
  }

  @Post('sessions/:id/coaching/reflection')
  @Header('Cache-Control', 'private, no-store')
  reflection(@Param('id') id: string, @Req() req: any, @Body() body: any) { return this.common.reflectCoaching(req.user.id, target(id), body) }

  @Post('sessions/:id/coaching/image')
  @UseInterceptors(upload)
  @Header('Cache-Control', 'private, no-store')
  image(@Param('id') id: string, @Req() req: any, @UploadedFile() file: Express.Multer.File, @Body() body: any) {
    if (!file) throw new BadRequestException('请选择解题图片')
    return this.common.coachingImage(req.user.id, target(id), file, body)
  }

  @Get('sessions/:id/coaching/images/:imageId')
  async readImage(@Param('id') id: string, @Param('imageId', ParseIntPipe) imageId: number, @Req() req: any, @Res() res: Response) {
    const image = await this.common.coachingMessageImage(req.user.id, target(id), imageId)
    sendImage(res, image)
  }

  @Get('sessions/:id/source-image')
  async sourceImage(@Param('id') id: string, @Req() req: any, @Res() res: Response) { sendImage(res, await this.common.sourceImage(req.user.id, target(id))) }

  @Post('sessions/:id/coaching/map/stream')
  async mapStream(@Param('id') id: string, @Req() req: any, @Body() body: any, @Res() res: Response) {
    const observation = new WrongQuestionLatency(latencyTrace(body?.traceId) ? body.traceId : randomUUID(), 'guide', 'other')
    const cancellation = startStream(res)
    let outcome: 'success' | 'failed' | 'cancelled' = 'failed'
    try {
      writeEvent(res, 'start', {})
      for await (const event of this.common.prepareLearningMapStream(req.user.id, target(id), cancellation.signal, observation)) {
        if (cancellation.signal.aborted) break
        writeEvent(res, event.type === 'completed' ? 'done' : event.type, event.type === 'completed' ? event.result : 'content' in event ? { content: event.content } : {})
        if (event.type === 'completed') outcome = 'success'
      }
    } catch (error) { streamError(res, error, cancellation.signal) }
    finally { if (cancellation.signal.aborted && outcome !== 'success') outcome = 'cancelled'; observation.mark('elapsedMs'); this.photos.recordConversationLatency({ operation: 'photo_server_map', modelCode: 'other', provider: 'internal', route: 'provider_default', streaming: true, outcome, elapsedMs: observation.elapsed(), firstContentMs: observation.times.firstDeltaMs ?? null, details: { ...observation.details(), sessionId: id } }); cancellation.abort(); res.end() }
  }

  @Post('sessions/:id/coaching/map/latency')
  mapLatency(@Param('id') id: string, @Req() req: any, @Body() body: any) { return this.photos.recordClientLatency(req.user.id, id, 'map', body) }

  @Post('sessions/:id/coaching/action/latency')
  actionLatency(@Param('id') id: string, @Req() req: any, @Body() body: any) { return this.photos.recordClientLatency(req.user.id, id, 'chat', body) }

  @Post('sessions/:id/coaching/action/stream')
  async actionStream(@Param('id') id: string, @Req() req: any, @Body() body: any, @Res() res: Response) {
    if (body?.action !== 'chat') throw new BadRequestException('流式入口只接收对话消息')
    const observation = new WrongQuestionLatency(latencyTrace(body?.traceId) ? body.traceId : randomUUID(), ['guide', 'explain', 'practice', 'review'].includes(body?.stage) ? body.stage : 'guide', messageKind(body?.message))
    const cancellation = startStream(res)
    let outcome: 'success' | 'failed' | 'cancelled' = 'failed'
    try {
      const result = await this.common.learningAction(req.user.id, target(id), body, { signal: cancellation.signal, observation, onDelta: content => { observation.mark('firstDeltaMs'); writeEvent(res, 'delta', { content }) } })
      if (!cancellation.signal.aborted) { writeEvent(res, 'done', result); outcome = 'success' }
    } catch (error) { streamError(res, error, cancellation.signal) }
    finally { if (cancellation.signal.aborted && outcome !== 'success') outcome = 'cancelled'; observation.mark('elapsedMs'); this.photos.recordConversationLatency({ operation: 'photo_server_chat', modelCode: String(observation.context.messageKind), provider: 'internal', route: 'provider_default', streaming: true, outcome, elapsedMs: observation.elapsed(), firstContentMs: observation.times.firstDeltaMs ?? null, details: { ...observation.details(), sessionId: id } }); cancellation.abort(); res.end() }
  }
}

function sendImage(res: Response, image: { mimeType: string; data: Buffer }) {
  res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('Content-Type', image.mimeType)
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.end(image.data)
}
function startStream(res: Response) {
  res.status(200); res.setHeader('Content-Type', 'text/event-stream'); res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Connection', 'keep-alive'); res.setHeader('X-Accel-Buffering', 'no'); res.flushHeaders?.()
  res.write(`:${' '.repeat(8192)}\n\n`)
  const controller = new AbortController()
  res.once('close', () => controller.abort())
  return controller
}
function writeEvent(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  ;(res as Response & { flush?: () => void }).flush?.()
}
function streamError(res: Response, error: unknown, signal: AbortSignal) {
  if (!signal.aborted) writeEvent(res, 'error', {
    message: error instanceof HttpException ? error.message : '教练回复暂未完成，已保存的内容会保留，请重试。',
    status: error instanceof HttpException ? error.getStatus() : 503,
    ...(error instanceof PhotoReplyRejected ? { code: 'photo_reply_rejected' } : {}),
  })
}
