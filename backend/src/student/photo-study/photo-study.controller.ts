import { PhotoTimingInterceptor, markPhotoReceived, photoTimingOutcome, photoTimingSnapshot, photoTimingMilestone } from './photo-timing'
import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, HttpCode, HttpException, Optional, Param, Patch, Post, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Response } from 'express'
import { ActiveRole } from '../../auth/decorators/active-role.decorator'
import { PhotoStudyService } from './photo-study.service'
import { PhotoRecognitionService } from './photo-recognition.service'
import { PhotoCollectionService } from './photo-collection.service'
import { PhotoPageAgentService } from './photo-page-agent.service'
import { decodePhotoRecordCommand, decodePhotoSaveCommand, decodePhotoCompleteSelection, decodePhotoTranscribeStreamCommand, decodePhotoIncrementalStreamCommand, decodePhotoTranscribeCommand, decodePhotoEditAnswerCommand, type PhotoReviewCommand, type PhotoTranscribeCommand } from './photo-agent-contract'
import type { BatchViewState, CandidatePatch, CollectionCommand, CollectionStyle, PhotoMode, QuestionVerification, Region, StructureCommand } from './photo-study.types'

@UseInterceptors(PhotoTimingInterceptor)
@Controller('student/photo-study')
@ActiveRole('student')
export class PhotoStudyController {
  constructor(private readonly photos: PhotoStudyService, private readonly recognition: PhotoRecognitionService, private readonly collection: PhotoCollectionService, @Optional() private readonly pageAgent?: PhotoPageAgentService) {}

  private studentId(req: any): number {
    const id = Number(req.user?.id)
    if (!req.user?.roles?.includes('student') || !Number.isSafeInteger(id) || id < 1) throw new ForbiddenException('仅学生可操作本人拍题')
    return id
  }

  @Get('saved-questions')
  @Header('Cache-Control', 'private, no-store')
  savedQuestions(@Req() req: any) { return this.photos.listFavorites(this.studentId(req)) }

  @Post('candidates/:id/edit-answer')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  editAnswer(@Req() req: any, @Param('id') id: string, @Body() body: unknown) {
    const command = decodePhotoEditAnswerCommand(body)
    if (!command) throw new BadRequestException('作答请求无效')
    return this.photos.editRecordedAnswer(this.studentId(req), id, command.answer, command.expectedRevision, command.expectedBatchRevision, command.requestId, command.confirmProtectedRevision)
  }

  @Post('candidates/:id/record')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  recordCandidate(@Req() req: any, @Param('id') id: string, @Body() body: unknown) {
    const command = decodePhotoRecordCommand(body)
    if (!command) throw new BadRequestException('录入请求无效')
    return this.photos.recordCandidate(this.studentId(req), id, command.expectedRevision, command.expectedBatchRevision, command.requestId, command.confirmCorrectedSource)
  }

  @Post('candidates/:id/save-to-book')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  saveFavorite(@Req() req: any, @Param('id') id: string, @Body() body: unknown) {
    const command = decodePhotoSaveCommand(body)
    if (!command) throw new BadRequestException('收藏请求无效')
    return this.photos.saveFavorite(this.studentId(req), id, command.expectedRevision, command.expectedBatchRevision, command.requestId)
  }

  @Post('batches')
  @Header('Cache-Control', 'private, no-store')
  create(@Req() req: any, @Body() body: { mode?: PhotoMode; requestId: string; targetNotebookId?: number | null; collectionStyle?: CollectionStyle; incremental?: boolean }) {
    if (body?.targetNotebookId !== undefined && body.targetNotebookId !== null && (!Number.isSafeInteger(body.targetNotebookId) || body.targetNotebookId < 1)) throw new BadRequestException('错题本编号无效')
    return this.photos.createBatch(this.studentId(req), body?.mode, body?.requestId, body?.targetNotebookId ?? null, body?.collectionStyle === undefined ? 'batch' : body.collectionStyle, body?.incremental ?? false)
  }

  @Get('batches')
  @Header('Cache-Control', 'private, no-store')
  batches(@Req() req: any, @Query('offset') rawOffset?: string) {
    const offset = rawOffset === undefined ? 0 : Number(rawOffset)
    if (!Number.isSafeInteger(offset) || offset < 0) throw new BadRequestException('页码无效')
    return this.photos.listBatches(this.studentId(req), offset)
  }

  @Post('batches/:id/presentation')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  presentation(@Req() req: any, @Param('id') id: string, @Body() body: { name?: string; candidateIds?: string[]; viewState?: BatchViewState; expectedRevision: number; requestId: string }) {
    return this.photos.presentation(this.studentId(req), id, body, body?.requestId)
  }

  @Get('draft')
  @Header('Cache-Control', 'private, no-store')
  latest(@Req() req: any) { return this.photos.latestDraft(this.studentId(req)) }

  @Get('drafts')
  @Header('Cache-Control', 'private, no-store')
  drafts(@Req() req: any, @Query('offset') rawOffset?: string) {
    const offset = rawOffset === undefined ? 0 : Number(rawOffset)
    if (!Number.isSafeInteger(offset) || offset < 0) throw new BadRequestException('草稿页码无效')
    return this.photos.listDrafts(this.studentId(req), offset)
  }

  @Get('batches/:id')
  @Header('Cache-Control', 'private, no-store')
  read(@Req() req: any, @Param('id') id: string) { return this.photos.readBatch(this.studentId(req), id) }

  @Patch('batches/:id')
  @Header('Cache-Control', 'private, no-store')
  updateTarget(@Req() req: any, @Param('id') id: string, @Body() body: { targetNotebookId: number | null; expectedRevision: number; requestId: string }) {
    if (!body || !Object.prototype.hasOwnProperty.call(body, 'targetNotebookId') || Object.keys(body).some(key => !['targetNotebookId', 'expectedRevision', 'requestId'].includes(key))) throw new BadRequestException('仅可修改目标错题本')
    return this.photos.updateTarget(this.studentId(req), id, body.targetNotebookId, body.expectedRevision, body.requestId)
  }

  @Post('batches/:id/intention')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  intention(@Req() req: any, @Param('id') id: string, @Body() body: { mode: PhotoMode; expectedRevision: number; requestId: string }) {
    return this.photos.changeIntention(this.studentId(req), id, body?.mode, body?.expectedRevision, body?.requestId)
  }

  @Post('batches/:id/acquisition')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  acquisition(@Req() req: any, @Param('id') id: string, @Body() body: { action: 'end' | 'resume'; expectedRevision: number; requestId: string }) {
    return this.photos.acquisition(this.studentId(req), id, body?.action, body?.expectedRevision, body?.requestId)
  }

  @Post('batches/:id/pages/reorder')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  reorder(@Req() req: any, @Param('id') id: string, @Body() body: { pageIds: string[]; expectedRevision: number; requestId: string }) {
    return this.photos.reorderPages(this.studentId(req), id, body?.pageIds, body?.expectedRevision, body?.requestId)
  }

  @Post('candidates/:id/verify')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  verify(@Req() req: any, @Param('id') id: string, @Body() body: { verification: QuestionVerification; expectedRevision: number; expectedBatchRevision: number; requestId: string }) {
    return this.photos.verifyCandidate(this.studentId(req), id, body?.verification, body?.expectedRevision, body?.expectedBatchRevision, body?.requestId)
  }

  @Post('batches/:id/structure')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  structure(@Req() req: any, @Param('id') id: string, @Body() body: StructureCommand & { requestId: string }) {
    return this.photos.changeStructure(this.studentId(req), id, body, body?.requestId)
  }

  @Post('batches/:id/pages')
  @UseInterceptors(FileInterceptor('file', { limits: { files: 1, fileSize: 10 * 1024 * 1024 } }))
  @Header('Cache-Control', 'private, no-store')
  savePage(@Req() req: any, @Param('id') id: string, @UploadedFile() file: Express.Multer.File, @Body() body: { requestId: string }) {
    markPhotoReceived()
    return this.photos.savePage(this.studentId(req), id, file, body?.requestId)
  }

  @Get('pages/:id/image')
  async pageImage(@Req() req: any, @Param('id') id: string, @Res() res: Response) {
    const image = await this.photos.readPageImage(this.studentId(req), id)
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Content-Type', image.mimeType)
    res.setHeader('Content-Length', image.data.length)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.end(image.data)
  }

  @Patch('batches/:batchId/candidates/:id')
  @Header('Cache-Control', 'private, no-store')
  saveCandidate(@Req() req: any, @Param('batchId') batchId: string, @Param('id') id: string, @Body() body: { expectedRevision: number; requestId: string; patch: CandidatePatch }) {
    if (!body || Object.keys(body).some(key => !['expectedRevision', 'requestId', 'patch'].includes(key))) throw new BadRequestException('修改内容无效')
    return this.photos.saveCandidate(this.studentId(req), batchId, id, body.expectedRevision, body.patch, body.requestId)
  }

  @Post('batches/:id/candidates')
  @Header('Cache-Control', 'private, no-store')
  createCandidate(@Req() req: any, @Param('id') id: string, @Body() body: { regions: Region[]; expectedRevision: number; requestId: string }) {
    if (!body || Object.keys(body).some(key => !['regions', 'expectedRevision', 'requestId'].includes(key))) throw new BadRequestException('题目区域无效')
    return this.photos.createCandidate(this.studentId(req), id, body.regions, body.expectedRevision, body.requestId)
  }

  @Post('pages/:id/transcribe')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  transcribe(@Req() req: any, @Param('id') id: string, @Body() body: PhotoTranscribeCommand) {
    return this.pageAgent!.transcribe(this.studentId(req), id, body)
  }

  @Post('pages/:id/transcribe/stream')
  async transcribeStream(@Req() req: any, @Param('id') id: string, @Body() body: unknown, @Res() res: Response) {
    const userId = this.studentId(req), command = decodePhotoTranscribeStreamCommand(body)
    if (!command) throw new BadRequestException('识别请求无效')
    res.status(200); res.setHeader('Content-Type', 'text/event-stream'); res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Connection', 'keep-alive'); res.setHeader('X-Accel-Buffering', 'no'); res.flushHeaders?.()
    res.write(`:${' '.repeat(8192)}\n\n`)
    const send = (event: string, value: unknown) => {
      if (res.destroyed || res.writableEnded) return
      res.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)
      ;(res as Response & { flush?: () => void }).flush?.()
    }
    try {
      // Preview is transient. The same owner still validates and commits the full
      // proposal; disconnects retain its existing bounded run/replay semantics.
      const result = await this.pageAgent!.transcribeStream(userId, id, { expectedBatchRevision: command.expectedBatchRevision, requestId: command.requestId }, command.endAcquisition === true, (content, first) => {
        if (content) photoTimingMilestone('preview_sent_at')
        const photoTiming = photoTimingSnapshot()
        send('delta', { content, ...(first ? { first } : {}), ...(photoTiming ? { photoTiming } : {}) })
      })
      const photoTiming = photoTimingSnapshot()
      if (photoTiming) send('delta', { content: '', photoTiming, diagnosticOnly: true })
      send('done', result)
    } catch (error) {
      photoTimingOutcome('failed')
      const photoTiming = photoTimingSnapshot()
      if (photoTiming) send('delta', { content: '', photoTiming, diagnosticOnly: true })
      send('error', { message: error instanceof HttpException ? error.message : '整页识别暂未完成，请重新读取结果后重试。', status: error instanceof HttpException ? error.getStatus() : 503 })
    } finally { res.end() }
  }

  @Post('pages/:id/reselect')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  reselect(@Req() req: any, @Param('id') id: string, @Body() body: unknown) {
    const command = decodePhotoTranscribeCommand(body)
    if (!command) throw new BadRequestException('识别范围请求无效')
    return this.photos.reselectPage(this.studentId(req), id, command.expectedBatchRevision, command.requestId)
  }

  @Post('pages/:id/transcribe/incremental-stream')
  async transcribeIncremental(@Req() req: any, @Param('id') id: string, @Body() body: unknown, @Res() res: Response) {
    const userId = this.studentId(req), command = decodePhotoIncrementalStreamCommand(body)
    if (!command || command.endAcquisition) throw new BadRequestException('识别请求无效')
    res.status(200); res.setHeader('Content-Type', 'text/event-stream'); res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Connection', 'keep-alive'); res.setHeader('X-Accel-Buffering', 'no'); res.flushHeaders?.()
    res.write(`:${' '.repeat(8192)}\n\n`)
    const send = (event: string, value: unknown) => {
      if (res.destroyed || res.writableEnded) return
      res.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)
      ;(res as Response & { flush?: () => void }).flush?.()
    }
    let sentFirstCandidate = false
    const sendTiming = () => {
      try {
        const photoTiming = photoTimingSnapshot()
        if (photoTiming) send('delta', { content: '', photoTiming, diagnosticOnly: true })
      } catch { /* Optional diagnostics cannot change candidate or terminal frames. */ }
    }
    try {
      const result = await this.pageAgent!.transcribeIncremental(userId, id, { expectedBatchRevision: command.expectedBatchRevision, requestId: command.requestId }, async (candidateId, batchId) => {
        if (sentFirstCandidate) return send('delta', { content: '', candidateId })
        sentFirstCandidate = true
        // Send the same authorized view as GET, once, only to clients that requested it.
        if (req.headers?.['x-photo-first-batch'] === '1' && !res.destroyed) {
          // A slow optional snapshot must not stall transcription. Fall back to the ID.
          let timer: ReturnType<typeof setTimeout> | undefined
          try {
            const firstBatch = await Promise.race([
              this.photos.readBatch(userId, batchId).catch(() => undefined),
              new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 100) }),
            ])
            send('delta', { content: '', candidateId, firstBatch })
          } finally { clearTimeout(timer) }
        } else send('delta', { content: '', candidateId })
        sendTiming()
      }, command.region)
      sendTiming()
      send('done', result)
    } catch (error) {
      photoTimingOutcome('failed')
      sendTiming()
      send('error', { message: error instanceof HttpException ? error.message : '整页识别暂未完成，请重新读取结果后重试。', status: error instanceof HttpException ? error.getStatus() : 503 })
    } finally { res.end() }
  }

  @Get('pages/:id/transcribe/:requestId/outcome')
  @Header('Cache-Control', 'private, no-store')
  transcriptionOutcome(@Req() req: any, @Param('id') id: string, @Param('requestId') requestId: string) {
    return this.pageAgent!.readTranscriptionOutcome(this.studentId(req), id, requestId)
  }

  @Post('pages/:id/transcribe/cancel')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  cancelTranscription(@Req() req: any, @Param('id') id: string, @Body() body: PhotoTranscribeCommand) {
    return this.pageAgent!.cancel(this.studentId(req), id, body)
  }

  @Post('candidates/:id/review')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  review(@Req() req: any, @Param('id') id: string, @Body() body: PhotoReviewCommand) {
    return this.photos.reviewWholePageCandidate(this.studentId(req), id, body)
  }

  @Post('pages/:id/locate')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  locate(@Req() req: any, @Param('id') id: string, @Body() body: { expectedBatchRevision: number; mobileSolve?: true }) {
    if (!body || Object.keys(body).some(key => !['expectedBatchRevision', 'mobileSolve'].includes(key)) || (body.mobileSolve !== undefined && body.mobileSolve !== true)) throw new BadRequestException('版本号无效')
    return this.recognition.locate(this.studentId(req), id, body.expectedBatchRevision, body.mobileSolve)
  }

  @Post('candidates/:id/conversation')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  conversation(@Req() req: any, @Param('id') id: string, @Body() body: { expectedRevision: number }) {
    if (!body || Object.keys(body).some(key => key !== 'expectedRevision')) throw new BadRequestException('版本号无效')
    return this.photos.startConversation(this.studentId(req), id, body.expectedRevision)
  }

  @Post('candidates/:id/recognize')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  recognize(@Req() req: any, @Param('id') id: string, @Body() body: { expectedRevision: number; mobileSolve?: true }) {
    if (!body || Object.keys(body).some(key => !['expectedRevision', 'mobileSolve'].includes(key)) || (body.mobileSolve !== undefined && body.mobileSolve !== true)) throw new BadRequestException('版本号无效')
    return this.recognition.recognize(this.studentId(req), id, body.expectedRevision, body.mobileSolve)
  }

  @Post('batches/:id/abandon')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  abandon(@Req() req: any, @Param('id') id: string, @Body() body: { expectedRevision: number; requestId: string }) {
    return this.photos.abandon(this.studentId(req), id, body?.expectedRevision, body?.requestId)
  }

  @Post('batches/:id/complete-selection')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  completeSelection(@Req() req: any, @Param('id') id: string, @Body() body: unknown) {
    const command = decodePhotoCompleteSelection(body)
    if (!command) throw new BadRequestException('完成请求无效')
    return this.photos.complete(this.studentId(req), id, command.expectedRevision, command.requestId, true, command.discardRemaining === true)
  }

  @Post('batches/:id/complete')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  complete(@Req() req: any, @Param('id') id: string, @Body() body: { expectedRevision: number; requestId: string }) {
    if (!body || Object.keys(body).some(key => !['expectedRevision', 'requestId'].includes(key))) throw new BadRequestException('完成请求无效')
    return this.photos.complete(this.studentId(req), id, body.expectedRevision, body.requestId)
  }

  @Post('candidates/:id/solve')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  solve(@Req() req: any, @Param('id') id: string, @Body() body: { expectedRevision: number; requestId: string }) {
    if (!body || Object.keys(body).some(key => !['expectedRevision', 'requestId'].includes(key))) throw new BadRequestException('解题请求无效')
    return this.collection.solve(this.studentId(req), id, body.expectedRevision, body.requestId)
  }

  @Post('batches/:id/collect')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  collect(@Req() req: any, @Param('id') id: string, @Body() body: CollectionCommand & { requestId: string }) {
    if (!body || Object.keys(body).some(key => !['expectedBatchRevision', 'targetNotebookId', 'candidates', 'requestId'].includes(key))) throw new BadRequestException('收录请求无效')
    return this.collection.collect(this.studentId(req), id, body, body.requestId)
  }
}
