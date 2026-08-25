import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { DocumentParserService } from '../document-parser/document-parser.service'
import { OcrService } from '../ocr/ocr.service'

export type DocumentImportStrategy = 'standard' | 'automatic' | 'ocr'

export type DocumentImportResult = {
  documentId: number
  knowledgeBaseId: number
  chunkStatus: number
  totalChunks: number
  qualityStatus: number | null
  failureReason: string | null
  processedBy: 'parser' | 'ocr' | 'parser_then_ocr'
  ocrAttempted: boolean
  ocrError?: string
  pagesProcessed?: number
  textLength?: number
}

/**
 * The single entry point for a document's import lifecycle.
 *
 * It intentionally remains in the Knowledge Administration module: the OCR
 * process is a remote capability, while the import lifecycle owns document
 * state, fallback rules, and KB aggregate consistency.
 */
@Injectable()
export class DocumentImportService {
  private readonly logger = new Logger(DocumentImportService.name)
  private readonly running = new Map<number, Promise<DocumentImportResult>>()

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly parser: DocumentParserService,
    private readonly ocr: OcrService,
  ) {}

  runInBackground(documentId: number, strategy: DocumentImportStrategy = 'standard') {
    void this.run(documentId, strategy).catch(error => {
      this.logger.error(`[BackgroundImport] document ${documentId} failed: ${error.message}`)
    })
  }

  run(documentId: number, strategy: DocumentImportStrategy): Promise<DocumentImportResult> {
    const existing = this.running.get(documentId)
    if (existing) return existing

    const task = this.execute(documentId, strategy).finally(() => {
      this.running.delete(documentId)
    })
    this.running.set(documentId, task)
    return task
  }

  private async execute(documentId: number, strategy: DocumentImportStrategy): Promise<DocumentImportResult> {
    const document = await this.prisma.knowledgeDocument.findUnique({ where: { id: documentId } })
    if (!document) throw new NotFoundException('文档不存在')

    let processedBy: DocumentImportResult['processedBy'] = 'parser'
    let ocrAttempted = false
    let ocrError: string | undefined
    let pagesProcessed: number | undefined
    let textLength: number | undefined

    if (strategy === 'ocr') {
      const ocrResult = await this.ocr.ocrDocument(documentId)
      ocrAttempted = true
      if (!ocrResult.success) throw new Error(ocrResult.error || 'OCR处理失败')
      processedBy = 'ocr'
      pagesProcessed = ocrResult.pagesProcessed
      textLength = ocrResult.textLength
    } else {
      await this.parser.parseDocument(documentId)
      let updated = await this.readDocument(documentId)

      if (strategy === 'automatic' && document.fileType === 'pdf' && this.shouldTryOcr(updated)) {
        ocrAttempted = true
        const ocrResult = await this.ocr.ocrDocument(documentId)
        if (ocrResult.success) {
          processedBy = 'parser_then_ocr'
          pagesProcessed = ocrResult.pagesProcessed
          textLength = ocrResult.textLength
          updated = await this.readDocument(documentId)
        } else {
          ocrError = ocrResult.error || 'OCR处理失败'
        }
      }
    }

    const updated = await this.readDocument(documentId)
    await this.syncKnowledgeBase(updated.knowledgeBaseId)
    return {
      documentId,
      knowledgeBaseId: updated.knowledgeBaseId,
      chunkStatus: updated.chunkStatus,
      totalChunks: updated.totalChunks,
      qualityStatus: updated.qualityStatus,
      failureReason: updated.failureReason,
      processedBy,
      ocrAttempted,
      ...(ocrError ? { ocrError } : {}),
      ...(pagesProcessed === undefined ? {} : { pagesProcessed }),
      ...(textLength === undefined ? {} : { textLength }),
    }
  }

  private shouldTryOcr(document: { totalChunks: number; qualityStatus: number | null }): boolean {
    return document.totalChunks === 0 || document.qualityStatus === 3
  }

  private async readDocument(documentId: number) {
    const document = await this.prisma.knowledgeDocument.findUnique({ where: { id: documentId } })
    if (!document) throw new NotFoundException('文档不存在')
    return document
  }

  private async syncKnowledgeBase(knowledgeBaseId: number) {
    const chunks = await this.prisma.knowledgeChunk.aggregate({
      where: { document: { knowledgeBaseId } },
      _count: true,
    })
    await this.prisma.knowledgeBase.update({
      where: { id: knowledgeBaseId },
      data: {
        totalChunks: chunks._count,
        parseStatus: chunks._count > 0 ? 2 : 0,
      },
    })
  }
}
