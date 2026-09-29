import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req, Res } from '@nestjs/common'
import { existsSync } from 'node:fs'
import type { Response } from 'express'
import { Permission } from '../auth/decorators/permission.decorator'
import { KnowledgeAdminService } from '../knowledge-admin/knowledge-admin.service'
import { TextbookKnowledgeReviewService, type ReviewDecision } from './textbook-knowledge-review.service'

@Controller('courses-admin/textbook-reviews')
export class TextbookKnowledgeReviewController {
  constructor(private readonly reviews: TextbookKnowledgeReviewService, private readonly documents: KnowledgeAdminService) {}

  @Get() @Permission('course:view', 'knowledge_base:view')
  list(@Req() req: any, @Query() query: Record<string, string | undefined>) {
    return this.reviews.listBooks(req.user.id, {
      gradeId: this.optionalPositive(query.gradeId, 'gradeId'),
      subjectId: this.optionalPositive(query.subjectId, 'subjectId'),
      textbookId: this.optionalPositive(query.textbookId, 'textbookId'),
      page: this.optionalPositive(query.page, 'page'),
      pageSize: this.optionalPositive(query.pageSize, 'pageSize'),
    })
  }

  @Get('points/:id') @Permission('course:view', 'knowledge_base:view')
  detail(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.reviews.getPointDetail(id, req.user.id)
  }

  @Post('points/:id/review') @Permission('course:view', 'course:edit', 'knowledge_base:view')
  review(@Param('id', ParseIntPipe) id: number, @Req() req: any,
    @Body() body: { decision?: ReviewDecision; note?: string; expectedRevision?: number; confirmedBindingId?: number } = {}) {
    return this.reviews.reviewKnowledgePoint({ actorId: req.user.id, knowledgePointId: id,
      decision: body?.decision as ReviewDecision, note: body?.note as string,
      expectedRevision: body?.expectedRevision as number, confirmedBindingId: body?.confirmedBindingId })
  }

  @Get('points/:id/source-file') @Permission('course:view', 'knowledge_base:view')
  async sourceFile(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: Response) {
    const documentId = await this.reviews.getSourceFileDocumentId(id, req.user.id)
    const file = await this.documents.getDocumentFile(documentId)
    if (file.fileType.toLowerCase() !== 'pdf' && file.fileType.toLowerCase() !== 'application/pdf') throw new BadRequestException('当前原书不是 PDF')
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`)
    res.type('application/pdf')
    if ('stream' in file) {
      file.stream.on('error', () => res.destroy())
      return file.stream.pipe(res)
    }
    if (!existsSync(file.filePath)) throw new BadRequestException('文档原文件不存在')
    return res.sendFile(file.filePath)
  }

  private optionalPositive(value: string | undefined, name: string): number | undefined {
    if (value === undefined) return undefined
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new BadRequestException(`${name} 必须是正整数`)
    return Number(value)
  }
}
