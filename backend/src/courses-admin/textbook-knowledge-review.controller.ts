import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, NotFoundException, Param, ParseIntPipe, Post, Query, Req, Res } from '@nestjs/common'
import type { Response } from 'express'
import { Permission } from '../auth/decorators/permission.decorator'
import { DOCUMENT_VERSION_SOURCE_STORAGE, type DocumentVersionSourceStorage } from '../knowledge-admin/document-versioning.ports'
import { TextbookKnowledgeReviewService, type ReviewDecision } from './textbook-knowledge-review.service'

@Controller('courses-admin/textbook-reviews')
export class TextbookKnowledgeReviewController {
  constructor(private readonly reviews: TextbookKnowledgeReviewService,
    @Inject(DOCUMENT_VERSION_SOURCE_STORAGE) private readonly sourceStorage: DocumentVersionSourceStorage) {}

  @Get() @Permission('course:view', 'knowledge_base:view')
  list(@Req() req: any, @Query() query: Record<string, string | undefined>) {
    return this.reviews.listBooks(req.user.id, req.user.activeRole, {
      gradeId: this.optionalPositive(query.gradeId, 'gradeId'),
      subjectId: this.optionalPositive(query.subjectId, 'subjectId'),
      textbookId: this.optionalPositive(query.textbookId, 'textbookId'),
      page: this.optionalPositive(query.page, 'page'),
      pageSize: this.optionalPositive(query.pageSize, 'pageSize'),
    })
  }

  @Get('points/:id') @Permission('course:view', 'knowledge_base:view')
  detail(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.reviews.getPointDetail(id, req.user.id, req.user.activeRole)
  }

  @Get('courses/:id/offline-sections/:sectionCode') @Permission('course:view', 'knowledge_base:view')
  offlineDetail(@Param('id',ParseIntPipe) id:number,@Param('sectionCode') code:string,@Req() req:any){return this.reviews.getOfflineSection(id,code,req.user.id,req.user.activeRole)}

  @Get('courses/:id/offline-sections/:sectionCode/source-file') @Permission('course:view', 'knowledge_base:view')
  async offlineSource(@Param('id',ParseIntPipe) id:number,@Param('sectionCode') code:string,@Query('expectedBatchId') batch:string,@Req() req:any,@Res() res:Response){
    const source=await this.reviews.getStructuredSourceFile(id,req.user.id,req.user.activeRole,batch,code)
    const opened=await this.sourceStorage.openImmutableRead(source.storageObjectRef).catch(()=>null)
    if(!opened||opened.sizeBytes!==source.sizeBytes){opened?.stream.destroy();throw new NotFoundException('候选原书文件不可用')}
    res.setHeader('Cache-Control','private, no-store');res.type('application/pdf')
    opened.stream.on('error',()=>res.destroy());return opened.stream.pipe(res)
  }

  @Post('points/:id/review') @Permission('course:view', 'course:edit', 'knowledge_base:view')
  review(@Param('id', ParseIntPipe) id: number, @Req() req: any,
    @Body() body: { decision?: ReviewDecision; note?: string; expectedRevision?: number; confirmedBindingId?: number } = {}) {
    if (!['admin_super', 'admin_authorized'].includes(req.user?.activeRole)) throw new ForbiddenException('仅授权管理员可写入知识点复核')
    return this.reviews.reviewKnowledgePoint({ actorId: req.user.id, knowledgePointId: id,
      activeRole: req.user.activeRole,
      decision: body?.decision as ReviewDecision, note: body?.note as string,
      expectedRevision: body?.expectedRevision as number, confirmedBindingId: body?.confirmedBindingId })
  }

  @Get('points/:id/structured-source-file') @Permission('course:view', 'knowledge_base:view')
  async structuredSourceFile(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: Response,
    @Query('expectedBatchId') expectedBatchId?: string) {
    const source = await this.reviews.getStructuredSourceFile(id, req.user.id, req.user.activeRole, expectedBatchId)
    const opened = await this.sourceStorage.openImmutableRead(source.storageObjectRef).catch(() => null)
    if (!opened || opened.sizeBytes !== source.sizeBytes) { opened?.stream.destroy(); throw new NotFoundException('候选原书文件不可用') }
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(source.fileName)}`)
    res.setHeader('Cache-Control', 'private, no-store'); res.type('application/pdf')
    opened.stream.on('error', () => res.destroy()); return opened.stream.pipe(res)
  }

  @Get('points/:id/source-file') @Permission('course:view', 'knowledge_base:view')
  async sourceFile(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: Response,
    @Query('expectedVersionRef') expectedVersionRef?: string) {
    const source = await this.reviews.getSourceFile(id, req.user.id, req.user.activeRole, expectedVersionRef)
    if (source.mediaType.toLowerCase() !== 'pdf' && source.mediaType.toLowerCase() !== 'application/pdf') throw new BadRequestException('当前原书不是 PDF')
    let opened: Awaited<ReturnType<DocumentVersionSourceStorage['openImmutableRead']>>
    try { opened = await this.sourceStorage.openImmutableRead(source.storageObjectRef) }
    catch { throw new NotFoundException('当前原书源文件不可用') }
    if (opened.sizeBytes !== source.sizeBytes) {
      opened.stream.destroy()
      throw new NotFoundException('当前原书源文件不可用')
    }
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(source.fileName)}`)
    res.setHeader('X-Document-Version-Ref', source.versionRef)
    res.setHeader('Cache-Control', 'private, no-store')
    res.type('application/pdf')
    opened.stream.on('error', () => res.destroy())
    return opened.stream.pipe(res)
  }

  private optionalPositive(value: string | undefined, name: string): number | undefined {
    if (value === undefined) return undefined
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new BadRequestException(`${name} 必须是正整数`)
    return Number(value)
  }
}
