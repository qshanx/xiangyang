import { randomUUID } from 'node:crypto'
import { WrongQuestionLatency, latencyTrace, messageKind } from './wrong-question-latency'
import { BadRequestException, Body, Controller, Get, Header, HttpException, Param, ParseIntPipe, Post, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Response } from 'express'
import { diskStorage } from 'multer'
import { mkdtempSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { StudentUploadedWrongQuestionService } from './student-uploaded-wrong-question.service'
import { coachAgentText, supportsCoachAgentUi } from './coach-agent-state'
import { coachComponentRequest } from './coach-component-request'

// Recognition staging must not be exposed by the public /uploads static handler.
const uploadDir = mkdtempSync(join(tmpdir(), 'xiangyang-wrong-question-intake-'))
const upload = FileInterceptor('file', {
  storage: diskStorage({ destination: uploadDir, filename: (_req, file, done) => done(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${extname(file.originalname)}`) }),
  limits: { files: 1, fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, done) => done(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
})
const sseProxyFlushPadding = `:${' '.repeat(8192)}\n\n`

@ActiveRole('student')
@Controller('student')
export class StudentUploadedWrongQuestionController {
  constructor(private readonly uploads: StudentUploadedWrongQuestionService) {}

  @Post('wrong-question-uploads')
  @UseInterceptors(upload)
  @Header('Cache-Control', 'private, no-store')
  async recognize(@UploadedFile() file: Express.Multer.File, @Req() req: any, @Body() body?: any) {
    if (!req.user?.roles?.includes('student') || !file) throw new BadRequestException('请上传一张清晰的 JPEG、PNG 或 WebP 题图')
    try { return body?.mode === 'conversation' ? await this.uploads.startImageConversation(req.user.id, file, body) : await this.uploads.recognize(req.user.id, file) } finally { try { unlinkSync(file.path) } catch {} }
  }

  @Post('wrong-question-uploads/stream')
  @UseInterceptors(upload)
  async recognizeStream(@UploadedFile() file: Express.Multer.File, @Req() req: any, @Res() res: Response) {
    if (!req.user?.roles?.includes('student') || !file) throw new BadRequestException('请上传一张清晰的 JPEG、PNG 或 WebP 题图')
    res.status(200)
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders?.()
    // A large ignored SSE comment defeats common reverse-proxy buffering without
    // pretending that the upstream model has already started responding.
    res.write(sseProxyFlushPadding)
    writeEvent(res, 'start', {})
    const cancellation = new AbortController()
    const cancel = () => cancellation.abort()
    res.on('close', cancel)
    try {
      let completed = false
      for await (const event of this.uploads.recognizeStream(req.user.id, file, cancellation.signal)) {
        if (cancellation.signal.aborted) break
        if (event.type === 'first_content') {
          writeEvent(res, 'first_content', {})
          continue
        }
        if (event.type === 'preview') {
          writeEvent(res, 'preview', event.preview)
          continue
        }
        completed = true
        writeEvent(res, 'done', event.result)
      }
      if (!completed && !cancellation.signal.aborted) writeEvent(res, 'error', { message: 'AI 识别未正常完成，请重新上传。' })
    } catch (error) {
      if (!cancellation.signal.aborted) writeEvent(res, 'error', { message: safeRecognitionMessage(error) })
    } finally {
      res.off('close', cancel)
      cancellation.abort()
      try { unlinkSync(file.path) } catch {}
      res.end()
    }
  }

  @Post('wrong-question-uploads/confirm')
  @Header('Cache-Control', 'private, no-store')
  confirm(@Body() body: unknown, @Req() req: any) { return this.uploads.confirm(req.user.id, body) }

  @Get('wrong-questions/:id/source-image')
  async sourceImage(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: Response, @Query('view') view?: string) {
    const source = await this.uploads.sourceImage(req.user.id, id, view === 'preview' ? 'wrong-book-preview' : undefined)
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Content-Type', source.mimeType)
    res.setHeader('Content-Length', source.data.length)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.end(source.data)
  }

  @Post('wrong-questions/:id/source-image')
  @UseInterceptors(upload)
  @Header('Cache-Control', 'private, no-store')
  async supplementSourceImage(@Param('id', ParseIntPipe) id: number, @UploadedFile() file: Express.Multer.File, @Req() req: any) {
    if (!file) throw new BadRequestException('请上传一张清晰的 JPEG、PNG 或 WebP 题图')
    try { return await this.uploads.supplementSourceImage(req.user.id, id, file) } finally { try { unlinkSync(file.path) } catch {} }
  }

  @Get('wrong-questions/:id/thumbnail')
  async thumbnail(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: Response) {
    const image = await this.uploads.thumbnail(req.user.id, id)
    // Store privately, but revalidate authorization before every reuse.
    res.setHeader('Cache-Control', 'private, no-cache')
    res.setHeader('Vary', 'Authorization')
    res.setHeader('ETag', image.etag)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    const matches = String(req.headers['if-none-match'] || '').split(',').map(value => value.trim().replace(/^W\//, ''))
    if (matches.includes(image.etag) || matches.includes('*')) { res.status(304).end(); return }
    res.setHeader('Content-Type', 'image/webp')
    res.setHeader('Content-Length', image.data.length)
    res.end(image.data)
  }

  @Get('wrong-questions/:id/upload-training')
  @Header('Cache-Control', 'private, no-store')
  training(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.uploads.training(req.user.id, id) }

  @Post('wrong-questions/:id/upload-training')
  @Header('Cache-Control', 'private, no-store')
  submitTraining(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any) { return this.uploads.submitTraining(req.user.id, id, body) }

  @Get('wrong-questions/:id/coaching')
  @Header('Cache-Control', 'private, no-store')
  async coaching(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.coachAgentProjection(await this.uploads.coaching(req.user.id, id), req.query?.agentUiVersion === '2' ? 2 : req.query?.agentUiVersion === '1' ? 1 : undefined) }

  private coachAgentProjection(value: any, version?: number) {
    if (!value?.conversation) return value
    return { ...value, conversation: { ...value.conversation, messages: value.conversation.messages.map(({ agentUi, agentRetry, agentSubmission, ...message }: any) => ({ ...message,
      ...(supportsCoachAgentUi(agentUi, version) ? { agentUi } : {}),
      ...(agentRetry && (version === 2 || version === 1 && agentRetry.version === 1) ? { agentRetry } : {}),
      ...(agentSubmission && (version === 2 || version === 1 && agentSubmission.version === 1) ? { agentSubmission } : {}),
      content: agentUi && !supportsCoachAgentUi(agentUi, version) ? coachAgentText(message.content, agentUi) : message.content })) } }
  }

  @Get('wrong-questions/:id/coaching/history')
  @Header('Cache-Control', 'private, no-store')
  history(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.uploads.learningHistory(req.user.id, id) }

  @Post('wrong-questions/:id/coaching/map')
  @Header('Cache-Control', 'private, no-store')
  map(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.uploads.prepareLearningMap(req.user.id, id) }

  @Post('wrong-questions/:id/coaching/map/diagram')
  @Header('Cache-Control', 'private, no-store')
  mapDiagram(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.uploads.prepareLearningMapDiagram(req.user.id, id) }

  @Post('wrong-questions/:id/coaching/map/stream')
  async mapStream(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: Response) {
    const cancellation = new AbortController()
    const cancel = () => cancellation.abort()
    res.on('close', cancel)
    res.status(200)
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders?.()
    res.write(sseProxyFlushPadding)
    writeEvent(res, 'start', {})
    try {
      const { componentVersion } = coachComponentRequest(req.user.id, req.headers?.['x-coach-components'])
      for await (const event of this.uploads.prepareLearningMapStream(req.user.id, id, cancellation.signal, componentVersion)) {
        if (cancellation.signal.aborted) break
        if (event.type === 'answer_preview') writeEvent(res, 'answer_preview', { content: event.content })
        else if (event.type === 'first_content') writeEvent(res, 'first_content', {})
        else if (event.type === 'delta') writeEvent(res, 'delta', { content: event.content })
        else writeEvent(res, 'done', event.result)
      }
    } catch (error) {
      if (!cancellation.signal.aborted) writeEvent(res, 'error', { message: safeLearningMapMessage(error) })
    } finally {
      res.off('close', cancel)
      cancellation.abort()
      res.end()
    }
  }

  @Get('wrong-questions/:id/coaching/images/:imageId')
  async coachingMessageImage(@Param('id', ParseIntPipe) id: number, @Param('imageId', ParseIntPipe) imageId: number, @Req() req: any, @Res() res: Response) {
    const image = await this.uploads.coachingMessageImage(req.user.id, id, imageId)
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Content-Type', image.mimeType)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.end(image.data)
  }

  @Post('wrong-questions/:id/coaching/image')
  @UseInterceptors(upload)
  @Header('Cache-Control', 'private, no-store')
  async coachingImage(@Param('id', ParseIntPipe) id: number, @UploadedFile() file: Express.Multer.File, @Req() req: any, @Body() body: any) {
    if (!file) throw new BadRequestException('请选择解题图片')
    try { return body?.mode === 'conversation' ? await this.uploads.saveConversationImage(req.user.id, id, file, body) : await this.uploads.coachingImage(req.user.id, id, file, body) } finally { try { unlinkSync(file.path) } catch {} }
  }

  @Post('wrong-questions/:id/coaching/action')
  @Header('Cache-Control', 'private, no-store')
  async action(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Body() body: any) { return this.coachAgentProjection(await this.uploads.learningAction(req.user.id, id, body), body?.agentUiVersion) }

  @Post('wrong-questions/:id/coaching/latency')
  @Header('Cache-Control', 'private, no-store')
  latency(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Body() body: unknown) { return this.uploads.recordClientLatency(req.user.id, id, body) }

  @Post('wrong-questions/:id/coaching/action/stream')
  async actionStream(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Body() body: any, @Res() res: Response) {
    if (!['chat', 'conversation_send'].includes(body?.action)) throw new BadRequestException('流式入口只接收对话消息')
    const observation = new WrongQuestionLatency(latencyTrace(body.traceId) ? body.traceId : randomUUID(), ['guide', 'explain', 'practice', 'review'].includes(body.stage) ? body.stage : 'unknown', messageKind(body.message))
    observation.context.wrongQuestionId = id
    if (typeof body.requestId === 'string' && /^[-a-zA-Z0-9]{8,80}$/.test(body.requestId)) observation.context.requestId = body.requestId
    let outcome: 'success' | 'failed' | 'cancelled' = 'failed'
    res.status(200)
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders?.()
    res.write(sseProxyFlushPadding)
    const cancellation = new AbortController()
    const cancel = () => cancellation.abort()
    res.on('close', cancel)
    try {
      const result = await this.uploads.learningAction(req.user.id, id, body, {
        ...coachComponentRequest(req.user.id, req.headers?.['x-coach-components'], req.headers?.['x-coach-figures']),
        signal: cancellation.signal, observation,
        onDelta: content => writeEvent(res, 'delta', { content }),
        onAccepted: conversation => writeEvent(res, 'accepted', this.coachAgentProjection({ conversation }, body.agentUiVersion)),
        onAgentUi: (agentUi, agentUiUpdates) => {
          if (supportsCoachAgentUi(agentUi, body.agentUiVersion)) writeEvent(res, 'agent_ui', { agentUi,
            ...(agentUiUpdates ? { agentUiUpdates: agentUiUpdates.filter(update => supportsCoachAgentUi(update.agentUi, body.agentUiVersion)) } : {}) })
        },
      })
      if (!cancellation.signal.aborted) { outcome = observation.context.replyStatus === 'failed' ? 'failed' : observation.context.replyStatus === 'stopped' ? 'cancelled' : 'success'; writeEvent(res, 'done', this.coachAgentProjection(result, body.agentUiVersion)) }
    } catch (error) {
      if (!cancellation.signal.aborted) writeEvent(res, 'error', { message: safeLearningMapMessage(error), status: error instanceof HttpException ? error.getStatus() : 503 })
    } finally {
      if (cancellation.signal.aborted) outcome = 'cancelled'
      res.off('close', cancel)
      cancellation.abort()
      res.end()
      this.uploads.recordConversationLatency({ operation: `wrongbook_server_${observation.context.stage}`, modelCode: String(observation.context.messageKind), provider: 'internal', route: 'provider_default', streaming: true,
        outcome, elapsedMs: observation.elapsed(), firstContentMs: observation.times.firstDeltaMs ?? null, details: observation.details() })
    }
  }

  @Post('wrong-questions/:id/coaching/single-practice')
  @Header('Cache-Control', 'private, no-store')
  singlePractice(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.uploads.prepareSinglePractice(req.user.id, id) }

  @Post('wrong-questions/:id/coaching/single-practice/answer')
  @Header('Cache-Control', 'private, no-store')
  singleAnswer(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Body() body: unknown) { return this.uploads.answerSinglePractice(req.user.id, id, body) }

  @Post('wrong-questions/:id/coaching/messages')
  @Header('Cache-Control', 'private, no-store')
  coachMessage(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any) { return this.uploads.coachMessage(req.user.id, id, body) }

  @Post('wrong-questions/:id/coaching/advance')
  @Header('Cache-Control', 'private, no-store')
  advanceCoaching(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any) { return this.uploads.advanceCoaching(req.user.id, id, body) }

  @Post('wrong-questions/:id/coaching/practice')
  @Header('Cache-Control', 'private, no-store')
  preparePractice(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.uploads.prepareCoachingPractice(req.user.id, id) }

  @Post('wrong-questions/:id/coaching/practice/submit')
  @Header('Cache-Control', 'private, no-store')
  submitPractice(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any) { return this.uploads.submitCoachingPractice(req.user.id, id, body) }

  @Post('wrong-questions/:id/coaching/reflection')
  @Header('Cache-Control', 'private, no-store')
  reflection(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any) { return this.uploads.reflectCoaching(req.user.id, id, body) }
}

function writeEvent(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  ;(res as Response & { flush?: () => void }).flush?.()
}

function safeRecognitionMessage(error: unknown) {
  if (error instanceof HttpException) {
    const response = error.getResponse()
    if (typeof response === 'string') return response
    if (response && typeof response === 'object' && typeof (response as { message?: unknown }).message === 'string') return (response as { message: string }).message
  }
  return 'AI 识别失败，请换一张更清晰的题图后重试。'
}

function safeLearningMapMessage(error: unknown) {
  if (error instanceof HttpException) {
    const response = error.getResponse()
    if (typeof response === 'string') return response
    if (response && typeof response === 'object' && typeof (response as { message?: unknown }).message === 'string') return (response as { message: string }).message
  }
  return '教练回复暂未完成，已保存的内容会保留，请重试。'
}
