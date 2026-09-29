/**
 * DocumentParserService v4 — 全格式文档解析服务
 *
 * 核心流程：
 *   1. 格式解析 (parsePdf/parseDocx/...)
 *   2. 扫描件检测 (isScannedPdf)
 *   3. 文本清洗 (cleanParseResult)
 *      - 字符级清理 (cleanLine)
 *      - 结构标准化 (normalizeStructure → 段落重建)
 *      - ★ 页类型分类 (classifyPage) → 每页标记为 title_page/copyright/toc/body/exercise/appendix/noise
 *      - ★ 文档类型推断 (inferDocumentType)
 *   4. 页类型写库 (DocumentContent.metadata.pageType)
 *   5. chunk 生成 (chunkText) → 每段文本
 *   6. ★ chunk contentType 标记 → buildChunkMeta 注入 contentType metadata
 *   7. ★ 真实质量评分 (assessTextQuality) → 基于 body 占比/噪音比例
 *   8. 自动生成 embedding
 *   9. 教材提取章节目录
 *   10. 标记 qualityStatus (1=PASS 2=WARN 3=FAIL)
 *
 * 页类型(PageType):
 *   title_page  — 封面/扉页
 *   copyright   — 版权页/出版信息
 *   toc         — 目录
 *   body        — 正文主体
 *   exercise    — 习题/练习/复习题
 *   appendix    — 附录/参考答案/后记
 *   reference   — 参考文献/索引
 *   noise       — 低质量/乱码/空白噪音
 *
 * Chunk content types:
 *   body        — 正文（RAG 首选）
 *   reference   — 章节参考信息
 *   exercise    — 可检索但非重点
 *   noise       — 低质量，RAG 不推荐
 */
import { Injectable, Logger } from '@nestjs/common'
import { Inject } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import * as crypto from 'crypto'
import * as path from 'path'
import * as fs from 'fs'
import { OutlineService } from '../outline/outline.service'
import { BlockifyService } from '../blockify/blockify.service'
import { EmbeddingService } from '../rag/embedding.service'
import { splitOcrPages } from '../ocr/ocr-pages.util'
import { cleanOcrConfidenceLine } from './ocr-confidence-cleaner'

const mammoth = require('mammoth')
const pdfParse = require('pdf-parse')
const XLSX = require('xlsx')
const { parse: csvParse } = require('csv-parse/sync')

type PageType = 'title_page' | 'copyright' | 'toc' | 'body' | 'exercise' | 'appendix' | 'reference' | 'noise'
type DocumentType = 'textbook' | 'exam_outline' | 'curriculum' | 'teacher_book' | 'exam_paper' | 'reference_book' | 'knowledge_outline' | 'teaching_material' | 'other'
type ChunkContentType = 'body' | 'reference' | 'exercise' | 'noise'

export interface ParsedContent {
  type: 'PAGE' | 'SECTION' | 'PARAGRAPH' | 'ROW'
  pageNumber?: number
  sheetName?: string
  rowIndex?: number
  sectionIndex?: number
  title?: string
  content: string
  pageType?: PageType
  metadata?: Record<string, any>
}

export interface ParseResult {
  fullText: string
  contents: ParsedContent[]
  pageCount?: number
  sheetCount?: number
  rowCount?: number
  documentType?: DocumentType
  formatInfo?: Record<string, any>
}

// PostgreSQL accepts large TEXT values, but bulk INSERTs containing an entire
// Markdown textbook in one row are fragile in the production driver path. Keep
// the parsed-content mirror bounded; the canonical Block/Chunk pipeline below
// still receives the complete ParseResult and is not truncated.
const DOCUMENT_CONTENT_MAX_CHARS = 48_000

function storageSafeText(value: string): string {
  // A few PDF-to-Markdown exporters leave a literal, incomplete `\\x` escape
  // in their output. PostgreSQL's legacy text/bytea handling rejects it while
  // importing a large VALUES list. Escape just that malformed sequence without
  // changing valid hexadecimal literals or ordinary textbook content.
  return value.replace(/\\x(?![0-9a-fA-F]{2})/g, '\\\\x')
}

function splitDocumentContent(value: string): string[] {
  if (value.length <= DOCUMENT_CONTENT_MAX_CHARS) return [value]
  const pieces: string[] = []
  let rest = value
  while (rest.length > DOCUMENT_CONTENT_MAX_CHARS) {
    let boundary = rest.lastIndexOf('\n', DOCUMENT_CONTENT_MAX_CHARS)
    if (boundary < DOCUMENT_CONTENT_MAX_CHARS / 2) boundary = rest.lastIndexOf('。', DOCUMENT_CONTENT_MAX_CHARS)
    if (boundary < DOCUMENT_CONTENT_MAX_CHARS / 2) boundary = DOCUMENT_CONTENT_MAX_CHARS
    pieces.push(rest.slice(0, boundary).trimEnd())
    rest = rest.slice(boundary).trimStart()
  }
  if (rest) pieces.push(rest)
  return pieces
}

type PdfTextItemWithPosition = {
  str?: string
  transform?: number[]
  width?: number
  height?: number
}

/**
 * PDF 文本流的绘制顺序经常和页面阅读顺序不同，教材的图文混排尤其明显。
 * 先按基线分行，再按行内横坐标排序，保证跨页续写文本位于下一页的开头。
 */
export function orderPdfTextItemsForReading(items: PdfTextItemWithPosition[]): PdfTextItemWithPosition[] {
  const positioned = items
    .filter(item => item.str?.trim())
    .map((item, index) => ({
      item,
      index,
      x: Number(item.transform?.[4] || 0),
      y: Number(item.transform?.[5] || 0),
      height: Math.max(1, Math.abs(Number(item.height || item.transform?.[0] || 0))),
    }))
    .sort((a, b) => b.y - a.y || a.x - b.x || a.index - b.index)

  const lines: Array<{ y: number; height: number; entries: typeof positioned }> = []
  for (const entry of positioned) {
    const line = lines.find(candidate => Math.abs(candidate.y - entry.y) <= Math.max(2, Math.min(candidate.height, entry.height) * 0.45))
    if (line) {
      line.entries.push(entry)
      continue
    }
    lines.push({ y: entry.y, height: entry.height, entries: [entry] })
  }

  return lines
    .sort((a, b) => b.y - a.y)
    .flatMap(line => line.entries.sort((a, b) => a.x - b.x || a.index - b.index).map(entry => entry.item))
}

/** 教材页码与页脚常被插到跨页续写正文中，解析时不作为正文块保留。 */
export function isPdfTextItemInPageBody(item: PdfTextItemWithPosition, pageHeight: number): boolean {
  const y = Number(item.transform?.[5] || 0)
  return y > Math.min(72, pageHeight * 0.1)
}

@Injectable()
export class DocumentParserService {
  private readonly logger = new Logger(DocumentParserService.name)
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly outlineService: OutlineService,
    private readonly blockifyService: BlockifyService,
    private readonly embedder: EmbeddingService,
  ) {}

  async parseDocument(docId: number): Promise<void> {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) { this.logger.warn(`[Parser] Document ${docId} not found, skipping`); return }

    // ★ Step 0: 幂等清理 — 清除该文档的所有历史解析产物
    await this.clearDocumentParseArtifacts(docId)

    await this.prisma.knowledgeDocument.update({ where: { id: docId }, data: { chunkStatus: 1 } })
    this.logger.log(`[Parser] Start parsing doc ${docId}: ${doc.fileName}`)

    try {
      const ext = path.extname(doc.fileName).toLowerCase()
      const SUPPORTED = new Set(['.pdf', '.docx', '.txt', '.md', '.xlsx', '.xls', '.csv'])

      if (!SUPPORTED.has(ext)) {
        this.logger.log(`[Parser] Unsupported: ${doc.fileName} (${ext})`)
        await this.prisma.knowledgeDocument.update({
          where: { id: docId }, data: { chunkStatus: 2, totalChunks: 0 },
        })
        return
      }

      if (!fs.existsSync(doc.filePath)) {
        this.logger.error(`[Parser] File not found: ${doc.filePath}`)
        await this.markFail(docId, 'FILE_NOT_FOUND'); return
      }

      // ─── Step 1: Format-specific parse ───
      let result: ParseResult
      try {
        switch (ext) {
          case '.pdf':  result = await this.parsePdf(doc.filePath); break
          case '.docx': result = await this.parseDocx(doc.filePath); break
          case '.txt':  result = await this.parseTxt(doc.filePath); break
          case '.md':   result = await this.parseMd(doc.filePath); break
          case '.xlsx': case '.xls': result = await this.parseXlsx(doc.filePath); break
          case '.csv':  result = await this.parseCsv(doc.filePath); break
          default: throw new Error(`Unsupported format: ${ext}`)
        }
      } catch (parseErr: any) {
        this.logger.error(`[Parser] ${ext} parse error: ${parseErr.message}`)
        const reason = ext === '.pdf' ? (parseErr.message.includes('Invalid PDF') ? 'PDF_INVALID_STRUCTURE' : 'PDF_PARSE_ERROR') : 'PARSE_ERROR'
        await this.markFail(docId, reason); return
      }

      // ─── Step 2: Scanned PDF detection ───
      if (ext === '.pdf' && this.isScannedPdf(result)) {
        this.logger.warn(`[Parser] SCANNED_PDF detected: ${doc.fileName}`)
        await this.markFail(docId, 'SCANNED_PDF'); return
      }

      if (!result.fullText || result.fullText.trim().length < 20) {
        await this.markFail(docId, 'NO_TEXT_EXTRACTED'); return
      }

      // ─── Step 2.5: Clean extracted text + classify pages ───
      const docType = this.inferDocumentType(doc.fileName)
      this.cleanParseResult(result, docType)
      this.logger.log(`[Parser] Cleaned+Classified: ${result.fullText.length} chars, ${result.contents.length} pages, type=${docType}`)

      // ─── Step 2.6: Assess text quality (REAL: based on body ratio, not chunk count) ───
      const textQuality = this.assessTextQuality(result, doc.fileName, docType)

      // ─── Step 3: Write DocumentContent with pageType in metadata (not in column) ───
      if (result.contents.length > 0) {
        const createData = this.buildDocumentContentRows(docId, doc.knowledgeBaseId, result.contents)
        // Bound the statement as well as individual rows. This makes a bad
        // source page fail safely at the parse gate instead of taking down the
        // whole marker-gated textbook import during a release.
        for (let index = 0; index < createData.length; index += 50) {
          await this.saveDocumentContentRows(createData.slice(index, index + 50))
        }
      }

            // ─── Step 3.5: Generate DocumentBlocks (NEW) ───
      const blocks = await this.blockifyService.blockify(result, {
        docType,
        fileName: doc.fileName,
        parser: result.formatInfo?.parserVersion || 'pdf',
        parseVersion: 'v5',
        pageCount: result.pageCount,
      })
      await this.blockifyService.saveBlocks(docId, doc.knowledgeBaseId, blocks)
      this.logger.log(`[Parser] ${blocks.length} blocks for doc ${docId}`)

      // ─── Step 3.6: Preview text from blocks ───
      const previewText = this.blockifyService.generatePreviewText(blocks)

      // ─── Step 4: Generate KnowledgeChunk from blocks ───
      const chunkInfos = this.blockifyService.buildChunksFromBlocks(blocks, { docType })
      for (let i = 0; i < chunkInfos.length; i++) {
        const ci = chunkInfos[i]
        await this.prisma.knowledgeChunk.create({
          data: {
            documentId: docId,
            chunkIndex: i,
            content: ci.content,
            contentHash: crypto.createHash('sha256').update(ci.content).digest('hex'),
            tokenCount: Math.ceil(ci.content.length / 1.5),
            metadata: ci.metadata,
            blockIdRange: ci.blockIdRange,
          },
        })
      }

      // ─── Step 5: Update doc status ───
      const hasContent = chunkInfos.length > 0
      const updateData: any = {
        chunkStatus: hasContent ? 2 : 3,
        totalChunks: chunkInfos.length,
        totalPages: result.pageCount ?? 0,
        totalSheets: result.sheetCount ?? 0,
        totalRows: result.rowCount ?? 0,
        ...(hasContent ? {} : { failureReason: 'NO_USABLE_CHUNKS' }),
      }
      await this.prisma.knowledgeDocument.update({ where: { id: docId }, data: updateData })
      this.logger.log(`[Parser] Doc ${docId}: ${chunkInfos.length} chunks`)

      await this.syncKbChunkCount(doc.knowledgeBaseId)

      // ─── Step 6: Auto-embed ───
      await this.autoEmbed(docId)

      // ─── Step 7: Outline extraction (textbooks only) ───
      const isTextbook = docType === 'textbook'
      let outlineGenerated = false
      if (isTextbook && result.fullText.length > 1000) {
        try {
          const entries = this.outlineService.extractOutlineFromPages(result.contents)
          if (entries.length >= 3) {
            await this.outlineService.saveOutline(docId, entries)
            outlineGenerated = true
            this.logger.log(`[Parser] ${entries.length} outlines for doc ${docId}`)
          }
        } catch (outlineErr: any) {
          this.logger.warn(`[Parser] Outline failed: ${outlineErr.message}`)
        }
        // ★ Fallback: 从 blocks 提取大纲（英文教材 Unit 模式）
        if (!outlineGenerated && blocks.length > 0) {
          try {
            const blockEntries = this.buildOutlineFromBlocks(blocks, doc.fileName)
            if (blockEntries.length >= 3) {
              await this.outlineService.saveOutline(docId, blockEntries)
              outlineGenerated = true
              this.logger.log(`[Parser] ${blockEntries.length} outlines from blocks for doc ${docId}`)
            }
          } catch (blockErr: any) {
            this.logger.warn(`[Parser] Block outline failed: ${blockErr.message}`)
          }
        }
      }

      // ─── Step 8: qualityStatus (REAL:基于正文占比) ───
      let qs = textQuality.status
      if (isTextbook && !outlineGenerated && qs === 1) qs = 2
      const reason = textQuality.issues.length > 0 ? textQuality.issues.join('; ') : null
      await this.prisma.knowledgeDocument.update({
        where: { id: docId }, data: {
          qualityStatus: qs,
          qualityCheckedAt: new Date(),
          failureReason: reason ? reason.substring(0, 500) : null,
        },
      }).catch(() => {})
      this.logger.log(`[Parser] Quality: status=${qs} body%=${(textQuality.bodyRatio*100).toFixed(1)} noise%=${(textQuality.noiseRatio*100).toFixed(1)} issues=${textQuality.issues.length}`)

    } catch (e: any) {
      this.logger.error(`[Parser] Failed doc ${docId}: ${e.message}`, e.stack)
      const detail = typeof e?.message === 'string'
        ? e.message.replace(/[\r\n\t]+/g, ' ').slice(0, 420)
        : 'UNKNOWN_ERROR'
      await this.markFail(docId, `PARSER_RUNTIME_ERROR:${detail}`)
    }
  }

  async parseKnowledgeBase(kbId: number): Promise<{ parsed: number; failed: number }> {
    const docs = await this.prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId: kbId, chunkStatus: 0 },
    })
    let parsed = 0, failed = 0
    for (const doc of docs) {
      try { await this.parseDocument(doc.id); parsed++ }
      catch { failed++ }
    }
    return { parsed, failed }
  }

  /**
   * Versioned import's read-only parser seam. It reuses this service's format
   * parsers and cleanup/classification rules, but deliberately never touches
   * `KnowledgeDocument` or any legacy artifact table.
   */
  async parseArtifactCandidate(filePath: string, fileName: string): Promise<
    | { kind: 'parsed'; candidate: { fullText: string; contents: ParsedContent[]; pageCount?: number; sheetCount?: number; rowCount?: number; documentType?: string; parserVersion?: string } }
    | { kind: 'ocr_required' }
    | { kind: 'failed'; failureCode: string }
  > {
    if (!filePath || !fileName || !fs.existsSync(filePath)) return { kind: 'failed', failureCode: 'FILE_NOT_FOUND' }
    const ext = path.extname(fileName).toLowerCase()
    try {
      let result: ParseResult
      switch (ext) {
        case '.pdf': result = await this.parsePdf(filePath); break
        case '.docx': result = await this.parseDocx(filePath); break
        case '.txt': result = await this.parseTxt(filePath); break
        case '.md': result = await this.parseMd(filePath); break
        case '.xlsx': case '.xls': result = await this.parseXlsx(filePath); break
        case '.csv': result = await this.parseCsv(filePath); break
        default: return { kind: 'failed', failureCode: 'UNSUPPORTED_FORMAT' }
      }
      if (ext === '.pdf' && this.isScannedPdf(result)) return { kind: 'ocr_required' }
      if (!result.fullText?.trim() || result.contents.length === 0) return { kind: 'failed', failureCode: 'NO_TEXT_EXTRACTED' }
      const documentType = this.inferDocumentType(fileName)
      this.cleanParseResult(result, documentType)
      if (!result.fullText?.trim() || result.contents.every(content => !content.content.trim())) return { kind: 'failed', failureCode: 'NO_TEXT_EXTRACTED' }
      return { kind: 'parsed', candidate: {
        fullText: result.fullText, contents: result.contents, pageCount: result.pageCount, sheetCount: result.sheetCount, rowCount: result.rowCount,
        documentType, parserVersion: String(result.formatInfo?.parserVersion || result.formatInfo?.parser || 'document-parser-v4'),
      } }
    } catch {
      return { kind: 'failed', failureCode: 'PARSE_ERROR' }
    }
  }

  // ═══ Format parsers ═══

    private async parsePdf(filePath: string): Promise<ParseResult> {
    const fileName = path.basename(filePath)
    const buf = fs.readFileSync(filePath)

    // ─── 策略1: pdfjs-dist（主解析器） ───
    let selectedResult: ParseResult | null = null
    let selectedParser = ''

    try {
      selectedResult = await this.parsePdfWithPdfjs(filePath)
      if (selectedResult && selectedResult.fullText && selectedResult.fullText.trim().length > 100) {
        selectedParser = 'pdfjs-dist'
        this.logger.log(`[Parser] pdfjs-dist: ${selectedResult.fullText.length} chars for ${fileName}`)
      }
    } catch (e: any) {
      this.logger.warn(`[Parser] pdfjs-dist failed: ${e.message}`)
    }

    // 检查提取质量：如果每个页面的平均文本太少，触发 OCR
    const pages = selectedResult?.pageCount || 0
    const avgCharsPerPage = pages > 0 ? (selectedResult?.fullText?.length || 0) / pages : 0
    // 自动 OCR：仅对小文件（≤15页）自动触发，大文件引导用户手动OCR
    const shouldAutoOcr = pages > 0 && pages <= 30 && (!selectedResult || !selectedResult.fullText || avgCharsPerPage < 50)

    if (shouldAutoOcr) {
      try {
        const OCR_URL = process.env.OCR_SERVICE_URL || 'http://localhost:3090/ocr'
        this.logger.log(`[Parser] Trying OCR: ${fileName} (avg ${avgCharsPerPage.toFixed(1)} chars/page)`)
        const form = new FormData()
        const blob = new Blob([buf], { type: 'application/pdf' })
        form.append('file', blob, 'document.pdf')
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 300000)
        const response = await fetch(OCR_URL, { method: 'POST', body: form, signal: controller.signal })
        clearTimeout(timer)
        if (response.ok) {
          const data = await response.json()
          if (data.success && data.text && data.text.trim().length > 100) {
            const ocrLen = data.text.trim().length
            const pdfLen = selectedResult?.fullText?.length || 0
            if (ocrLen > pdfLen * 1.2) {
              const ocrPages = data.pages || 1
              const contents = splitOcrPages(data.text.trim(), ocrPages).map((page, index) => ({
                type: 'PAGE' as const,
                pageNumber: page.pageNumber,
                sectionIndex: index,
                content: page.content,
                metadata: { source: 'ocr', ocrPages },
              }))
              selectedResult = { fullText: data.text.trim(), contents, pageCount: ocrPages, formatInfo: { parserVersion: 'ocr', pageCount: ocrPages } }
              selectedParser = 'ocr'
              this.logger.log(`[Parser] OCR: ${ocrLen} chars for ${fileName}`)
            }
          }
        }
      } catch (ocrErr: any) {
        this.logger.warn(`[Parser] OCR failed: ${ocrErr.message}`)
      }
    }

    // 如果 OCR 也没得到结果或结果太少，用 pdf-parse 兜底
    if (!selectedResult || !selectedResult.fullText || selectedResult.fullText.trim().length < 100) {
      try {
        const pdfParseResult = await pdfParse(buf)
        const rawText = pdfParseResult.text || ''
        const pageCount = pdfParseResult.numpages || 0
        if (rawText.trim().length > 100) {
          const pages2 = rawText.split(/\f/).filter(p => p.trim().length > 0)
          const contents = pages2.map((text: string, i: number) => ({
            type: 'PAGE' as const, pageNumber: i + 1, sectionIndex: i,
            content: text.trim(), metadata: { pageNum: i + 1, totalPages: pageCount },
          }))
          selectedResult = { fullText: rawText.trim(), contents, pageCount, formatInfo: { parserVersion: 'pdf-parse', pageCount } }
          selectedParser = 'pdf-parse'
          this.logger.log(`[Parser] pdf-parse fallback: ${rawText.trim().length} chars`)
        }
      } catch {}
    }

    if (!selectedResult || !selectedResult.fullText || selectedResult.fullText.trim().length < 50) {
      this.logger.warn(`[Parser] All parsers failed for ${fileName}`)
      return { fullText: '', contents: [], pageCount: 0, formatInfo: { parserVersion: 'all-failed' } }
    }

    return selectedResult
  }

  /**
   * 用 pdfjs-dist 提取 PDF 文本（回退策略）。
   * pdfjs-dist 的 getTextContent() 比 pdf-parse（旧版 pdf.js v2.0.550）
   * 更新、更健壮，能处理许多 pdf-parse 无法提取的 PDF。
   */
  
  /**
   * 判断 pdfjs 文本项是否应保留。
   * 抽取阶段只过滤绝对非正文项，详细分类由下游 BlockifyService 处理。
   */
    private isBodyTextItem(item: any, styles: any): boolean {
    const text = item.str || ''
    // 保留所有非空文本项 — pdfjs 对 CJK 文本会将每个字拆成独立 item
    // 分类过滤由下游 BlockifyService 统一处理
    return text.trim().length > 0
  }

private async parsePdfWithPdfjs(filePath: string): Promise<ParseResult | null> {
    try {
      const pdfjsLib = require('pdfjs-dist')
      // 不加载 worker，在主线程同步解析（避免额外 worker 文件路径问题）
      pdfjsLib.GlobalWorkerOptions.workerSrc = undefined

      const buf = fs.readFileSync(filePath)
      const doc = await pdfjsLib.getDocument({ data: buf.buffer || buf }).promise
      const pageCount = doc.numPages || 0

      const contents: ParsedContent[] = []
      const pageTexts: string[] = []

      for (let i = 1; i <= pageCount; i++) {
        const page = await doc.getPage(i)
        const tc = await page.getTextContent()
        const pageHeight = page.getViewport({ scale: 1 }).height
        // ★ 只取正文区域：利用 pdfjs 文本项的 font-size / content 元数据过滤图表标签
        const bodyItems = orderPdfTextItemsForReading(
          tc.items.filter((item: any) => this.isBodyTextItem(item, tc.styles) && isPdfTextItemInPageBody(item, pageHeight)),
        )
        const pageText = bodyItems
          .map((item: any) => item.str)
          .join(' ')
          .trim()
        pageTexts.push(pageText)
        contents.push({
          type: 'PAGE',
          pageNumber: i,
          sectionIndex: i - 1,
          content: pageText,
          metadata: { pageNum: i, totalPages: pageCount, source: 'pdfjs-dist', filterStats: { total: tc.items.length, kept: bodyItems.length } },
        })
      }

      doc.destroy()

      const fullText = pageTexts.join('\n').trim()
      this.logger.log(`[Parser] pdfjs-dist extracted ${pageCount} pages, ${fullText.length} chars from ${path.basename(filePath)}`)

      return {
        fullText,
        contents,
        pageCount,
        formatInfo: { parserVersion: 'pdfjs-dist', pageCount },
      }
    } catch (e: any) {
      this.logger.warn(`[Parser] pdfjs-dist fallback failed: ${e.message}`)
      return null
    }
  }

  /**
   * 判断是否需要对 pdf-parse 结果尝试 pdfjs-dist 回退。
   * 条件更宽松，不急于判死刑——只要有一线可能就试 pdfjs。
   */
  private isCandidateForPdfjsFallback(result: ParseResult): boolean {
    if (!result.pageCount || result.pageCount < 2) return false
    const ft = result.fullText
    // 每页少于 50 字符 → 很可能丢文本了
    if (ft.trim().length < result.pageCount * 50) return true
    // 超过 5 页的文档，少于 50% 的页有实质内容 → 可能漏提取
    const pagesWithContent = result.contents.filter(c => c.content.length > 50).length
    if (result.pageCount > 5 && pagesWithContent < result.pageCount * 0.5) return true
    return false
  }

  /**
   * 比较 pdfjs 和 pdf-parse 的页分布质量。
   * pdfjs 的分页通常更准确（逐页 getTextContent），
   * 如果 pdfjs 的结果有更多页包含实质内容，说明分页更合理。
   */
  private hasBetterPageDistribution(pdfjsResult: ParseResult, pdfParseResult: ParseResult): boolean {
    if (!pdfjsResult.pageCount || pdfjsResult.pageCount < 2) return false
    const pdfjsPagesWithContent = pdfjsResult.contents.filter(c => c.content.length > 50).length
    const pdfParsePagesWithContent = pdfParseResult.contents.filter(c => c.content.length > 50).length
    // 如果 pdfjs 将文本分布到了更多页面上 → 采用 pdfjs
    return pdfjsPagesWithContent > pdfParsePagesWithContent * 1.5
  }

  private async parseDocx(filePath: string): Promise<ParseResult> {
    const textResult = await mammoth.extractRawText({ path: filePath })
    const rawText = textResult.value || ''
    const contents: ParsedContent[] = []
    let sectionIdx = 0
    const stripHtml = (s: string) => s.replace(/<[^>]+>/g, '').trim()

    try {
      const htmlResult = await mammoth.convertToHtml({ path: filePath })
      const rawHtml = htmlResult.value || ''

      if (rawHtml.length > 0 && rawHtml.length < 5 * 1024 * 1024) {
        // Extract tables as Markdown
        const tableMap = new Map<number, string>()
        const tablePattern = /<table[\s\S]*?<\/table>/gi
        let tm: RegExpExecArray | null = tablePattern.exec(rawHtml)
        while (tm !== null) {
          const tblHtml = tm[0]
          const rowPattern = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
          const rows: string[][] = []
          let rm: RegExpExecArray | null = rowPattern.exec(tblHtml)
          while (rm !== null) {
            const cellPattern = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi
            const cells: string[] = []
            let cm: RegExpExecArray | null = cellPattern.exec(rm[1])
            while (cm !== null) {
              cells.push(stripHtml(cm[1]))
              cm = cellPattern.exec(rm[1])
            }
            if (cells.length > 0) rows.push(cells)
            rm = rowPattern.exec(tblHtml)
          }
          if (rows.length > 0) {
            const colCount = Math.max(...rows.map(r => r.length))
            const headerSep = '|' + ' --- |'.repeat(colCount)
            const mdRows = rows.map(row => { const p = [...row]; while (p.length < colCount) p.push(''); return '| ' + p.join(' | ') + ' |' })
            tableMap.set(tm.index, mdRows.join('\n') + '\n' + headerSep)
          }
          tm = tablePattern.exec(rawHtml)
        }

        // Extract blocks in reading order
        const blockPattern = /<(h[1-6]|p|li|tr|div|blockquote)[^>]*>[\s\S]*?<\/\1>/gi
        const blocks: Array<{ tag: string; html: string; index: number }> = []
        let bm: RegExpExecArray | null = blockPattern.exec(rawHtml)
        while (bm !== null) {
          blocks.push({ tag: bm[1], html: bm[0], index: bm.index })
          bm = blockPattern.exec(rawHtml)
        }

        for (const blk of blocks) {
          const tag = blk.tag
          const innerHtml = blk.html.replace(new RegExp('^<' + tag + '[^>]*>'), '').replace(new RegExp('</' + tag + '>$'), '')

          // Check if this block is part of a table
          let isTableBlock = false
          for (const [tblStart, mdTable] of tableMap) {
            if (blk.index >= tblStart && blk.index < tblStart + 500) {
              if (!contents.some(c => c.content === mdTable)) {
                contents.push({ type: 'ROW', sectionIndex: sectionIdx++, content: mdTable, metadata: { type: 'table', format: 'markdown' } })
              }
              isTableBlock = true
              break
            }
          }
          if (isTableBlock) continue

          const text = stripHtml(innerHtml)
          if (!text) continue

          if (tag.startsWith('h')) {
            const level = parseInt(tag[1])
            contents.push({ type: 'SECTION', sectionIndex: sectionIdx++, title: text, content: text, metadata: { type: 'heading', level } })
          } else if (tag === 'li') {
            const isOrdered = blk.html.includes('<ol')
            contents.push({ type: 'PARAGRAPH', sectionIndex: sectionIdx++, content: (isOrdered ? '# ' : '- ') + text, metadata: { type: 'list_item' } })
          } else {
            contents.push({ type: 'PARAGRAPH', sectionIndex: sectionIdx++, content: text, metadata: { type: 'paragraph' } })
          }
        }
      }
    } catch (htmlErr: any) {
      this.logger.warn('[parseDocx] HTML parsing skipped: ' + htmlErr.message)
    }

    if (contents.length === 0) {
      const paragraphs = rawText.split(/\n\s*\n/).filter(p => p.trim().length > 0)
      for (const para of paragraphs) {
        const isHeading = /^第[一二三四五六七八九十百]+[章节篇课]/.test(para) || /^(Unit|Lesson|Section)\s+\d/i.test(para)
        contents.push({
          type: isHeading ? 'SECTION' : 'PARAGRAPH',
          sectionIndex: sectionIdx++,
          content: para.trim(),
          metadata: { type: isHeading ? 'heading' : 'paragraph' },
        })
      }
    }

    return { fullText: rawText.trim(), contents, formatInfo: { parser: 'mammoth' } }
  }

  private async parseTxt(filePath: string): Promise<ParseResult> {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const paragraphs = raw.split(/\n\s*\n/).filter(p => p.trim().length > 0)
    const contents: ParsedContent[] = paragraphs.map((text, i) => ({
      type: 'PARAGRAPH',
      sectionIndex: i,
      content: text.trim(),
    }))
    return { fullText: raw.trim(), contents, rowCount: paragraphs.length }
  }

  private async parseMd(filePath: string): Promise<ParseResult> {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const lines = raw.split('\n')
    const contents: ParsedContent[] = []
    let sectionIdx = 0
    let currentSection = ''
    let currentPageNumber: number | undefined

    // 教材类非heading标题检测规则
    const UNIT_LINE = /^(第[一二三四五六七八九十百零]+[单元篇章部集])(\s*.*)$/
    const LESSON_LINE = /^(第\s*\d+\s*课\s*\S+)/
    const PAGE_HEADING = /^#{2,6}\s*第\s*(\d+)\s*页\s*$/
    const PAGE_COMMENT = /^<!--\s*page\s+(\d+)\s*-->$/i
    let maxPageNumber = 0
    const flushCurrentSection = () => {
      if (!currentSection.trim()) return
      contents.push({
        type: 'PARAGRAPH', sectionIndex: sectionIdx++,
        content: currentSection.trim(),
        ...(currentPageNumber === undefined ? {} : { pageNumber: currentPageNumber }),
      })
      currentSection = ''
    }

    for (const rawLine of lines) {
      // OCR 置信度标记（如 "0.500 平均数"）混在正文里会污染标题识别与
      // 关键词召回；在进入标题/段落分支前先按行清洗（纯函数，防误删小数）。
      const line = cleanOcrConfidenceLine(rawLine.trimRight())

      // ── 过滤行 ──
      // MinerU 图片URL: ![](https://cdn-mineru...)
      if (/^!\[.*\]\(https?:\/\/cdn-mineru/i.test(line)) continue
      // 纯图片语法行
      if (/^!\[.*\]\(.*\)$/.test(line)) continue
      // 纯URL行
      if (/^https?:\/\/\S+$/.test(line)) continue
      // 纯空白行（非空行保留用于段落区分）
      if (/^\s*$/.test(line)) { currentSection += '\n'; continue }
      // MinerU 特定噪音（纯数字/纯符号/纯占位）
      if (/^[\s\d\-_—=+*·.]+$/.test(line) && line.length > 3) continue
      // 只包含URL的行（行内容几乎全部是URL）

      // PDF-to-Markdown sources use an H2 marker for each physical page.
      // Preserve it as page metadata instead of treating it as a heading; the
      // textbook outline extractor relies on the original table-of-contents
      // pages being distinguishable from body pages.
      const pageMarker = line.match(PAGE_HEADING) || line.match(PAGE_COMMENT)
      if (pageMarker) {
        flushCurrentSection()
        currentPageNumber = Number(pageMarker[1])
        maxPageNumber = Math.max(maxPageNumber, currentPageNumber)
        continue
      }

      // ── 检测标题 ──
      const headingMatch = line.match(/^(#{1,6})\s+(.+)/)
      const unitMatch = !headingMatch ? line.match(UNIT_LINE) : null
      const lessonMatch = !headingMatch && !unitMatch ? line.match(LESSON_LINE) : null

      if (headingMatch || unitMatch || lessonMatch) {
        // Save previous section content
        flushCurrentSection()

        let title: string
        let level: number
        let metaType: string

        if (headingMatch) {
          level = headingMatch[1].length
          title = headingMatch[2].trim()
          metaType = 'markdown_h' + level
        } else if (unitMatch) {
          level = 1
          title = unitMatch[1] + (unitMatch[2] || '').trim()
          metaType = 'unit'
        } else {
          level = 2
          title = lessonMatch![1].trim()
          metaType = 'lesson'
        }

        contents.push({
          type: 'SECTION', sectionIndex: sectionIdx++,
          title,
          content: title,
          ...(currentPageNumber === undefined ? {} : { pageNumber: currentPageNumber }),
          metadata: { headingLevel: level, headingType: metaType },
        })
      } else {
        currentSection += line + '\n'
      }
    }
    flushCurrentSection()

    // 重建 fullText（排除过滤行 + 保留段落结构）
    const cleanFullText = contents.map(c => c.content).filter(Boolean).join('\n\n')

    return {
      fullText: cleanFullText || raw.trim(),
      contents,
      ...(maxPageNumber > 0 ? { pageCount: maxPageNumber } : {}),
    }
  }

  private async parseXlsx(filePath: string): Promise<ParseResult> {
    const workbook = XLSX.readFile(filePath)
    const sheetNames = workbook.SheetNames
    const fullTextParts: string[] = []
    const contents: ParsedContent[] = []
    let totalRows = 0

    for (const sheetName of sheetNames) {
      const sheet = workbook.Sheets[sheetName]
      const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })

      for (let ri = 0; ri < rows.length; ri++) {
        const row = rows[ri]
        const rowText = row.filter((c: any) => c !== '').join(' ')
        if (rowText.trim().length === 0) continue
        totalRows++
        contents.push({
          type: 'ROW',
          sheetName,
          rowIndex: ri + 1,
          sectionIndex: contents.length,
          content: rowText,
          metadata: { sheetName, rowIndex: ri + 1, columns: row.filter((c: any) => c !== '') },
        })
        fullTextParts.push(`[${sheetName}#${ri + 1}] ${rowText}`)
      }
    }

    return {
      fullText: fullTextParts.join('\n'),
      contents,
      sheetCount: sheetNames.length,
      rowCount: totalRows,
      formatInfo: { sheetNames },
    }
  }

  private async parseCsv(filePath: string): Promise<ParseResult> {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const records: string[][] = csvParse(raw, { skip_empty_lines: true, relax_column_count: true })
    const contents: ParsedContent[] = []
    const fullTextParts: string[] = []

    for (let ri = 0; ri < records.length; ri++) {
      const row = records[ri] || []
      const rowText = row.filter(c => c && c.trim()).join(' ')
      if (rowText.trim().length === 0) continue
      contents.push({
        type: 'ROW',
        rowIndex: ri + 1,
        sectionIndex: contents.length,
        content: rowText,
        metadata: { rowIndex: ri + 1, columns: row.filter(c => c && c.trim()) },
      })
      fullTextParts.push(`[#${ri + 1}] ${rowText}`)
    }

    return {
      fullText: fullTextParts.join('\n'),
      contents,
      rowCount: records.length,
      formatInfo: { totalRows: records.length },
    }
  }

  // ═══ Text Cleaning & Quality Assessment (v4) ═══

  private inferDocumentType(fileName: string): DocumentType {
    const n = fileName || ''
    if (/教师用书|教参|教学用书/.test(n)) return 'teacher_book'
    if (/课程标准/.test(n)) return 'curriculum'
    if (/考试大纲|考纲/.test(n)) return 'exam_outline'
    if (/知识大纲/.test(n)) return 'knowledge_outline'
    if (/试卷|模拟.*卷|月考/.test(n)) return 'exam_paper'
    if (/教材|教科书|必修|选择性必修/.test(n)) return 'textbook'
    if (/教师版|学生版|讲义|衔接|专题\d|同步/.test(n)) return 'teaching_material'
    if (/人教|鲁教|沪科|苏教|北师大/.test(n)) return 'textbook'
    return 'other'
  }

  private cleanParseResult(result: ParseResult, docType: DocumentType): void {
    const cleanedFullTextParts: string[] = []
    for (const c of result.contents) {
      c.content = this.cleanLine(c.content)
      // document_contents.title is VARCHAR(500); retain the full heading in
      // content while bounding its display/index field for every parser type.
      if (c.title) c.title = this.cleanLine(c.title).slice(0, 500)
      c.pageType = this.classifyPage(c.content, c.pageNumber || 0, result.pageCount || 1, docType)
      if (c.content.trim().length > 0) cleanedFullTextParts.push(c.content)
    }
    result.fullText = cleanedFullTextParts.join('\n')
    result.fullText = this.normalizeStructure(result.fullText)
    result.documentType = docType
  }

  private buildDocumentContentRows(documentId: number, knowledgeBaseId: number, contents: ParsedContent[]): Prisma.DocumentContentCreateManyInput[] {
    const rows: Prisma.DocumentContentCreateManyInput[] = []
    for (const [contentIndex, source] of contents.entries()) {
      const content = storageSafeText(source.content)
      const title = source.title ? storageSafeText(source.title).slice(0, 500) : null
      const sheetName = source.sheetName ? storageSafeText(source.sheetName).slice(0, 200) : null
      for (const [partIndex, part] of splitDocumentContent(content).entries()) {
        if (!part) continue
        rows.push({
          documentId,
          knowledgeBaseId,
          contentType: source.type,
          pageNumber: source.pageNumber ?? null,
          sheetName,
          rowIndex: source.rowIndex ?? null,
          sectionIndex: source.sectionIndex ?? contentIndex,
          title: partIndex === 0 ? title : null,
          content: part,
          charCount: part.length,
          sortOrder: rows.length,
          metadata: { ...(source.metadata || {}), pageType: source.pageType, sourceContentIndex: contentIndex, contentPartIndex: partIndex },
        })
      }
    }
    return rows
  }

  private async saveDocumentContentRows(rows: Prisma.DocumentContentCreateManyInput[]): Promise<void> {
    try {
      await this.prisma.documentContent.createMany({ data: rows })
    } catch (error: any) {
      // Prisma's PostgreSQL createMany path may serialize a literal `\\x` in
      // older Markdown exports as a bytea escape. A normal parameterized
      // INSERT does not share that parser path, so retry the same prepared rows
      // one by one. Any genuine invalid row still throws and marks only that
      // document as failed at the existing import gate.
      if (!/hex escape|column is too long/i.test(String(error?.message || error))) throw error
      this.logger.warn(`[Parser] Retrying ${rows.length} parsed rows with single-row inserts after bulk INSERT compatibility failure`)
      for (const row of rows) await this.prisma.documentContent.create({ data: row })
    }
  }

  private classifyPage(text: string, pageNum: number, totalPages: number, docType: DocumentType): PageType {
    const t = text.trim()
    if (t.length < 10) return 'noise'
    const lines = t.split('\n').filter(l => l.trim().length > 0)
    if (lines.length < 3) {
      if (!/[一-鿿]/.test(t) && t.replace(/[\s\dA-Za-z.,;:!?()（）\[\]]/g, '').length > t.length * 0.5) return 'noise'
    }
    const copyrightScore = [/ISBN/i, /定价/, /出版/, /印刷/, /发行/, /版\s*次/, /字\s*数/, /开\s*本/, /印\s*张/, /书\s*号/, /审图号/, /绿色印刷/, /著作权/, /版权所有/, /违者必究/, /举报电话/, /价格批准/, /责任编辑/, /封面设计/, /责任校对/, /山东出版/].filter(p => p.test(t)).length
    if (copyrightScore >= 3) return 'copyright'  // ★ 提高阈值：从≥2改为≥3，减少正文误判
    if (/^[◎]?ISBN/i.test(t) || /^定价[：:]\s*[\d.]+元/.test(t)) return 'copyright'
    const hasChapterMark = /第[一二三四五六七八九十\d百]+[章节篇]/.test(t) || /\d+\.\s*[A-Z一-鿿]/.test(t)
    const isEarlyPage = pageNum <= Math.max(3, Math.ceil(totalPages * 0.05))
    if (isEarlyPage && !hasChapterMark && (/出版社/.test(t) || /年级|上册|下册|全一册|必修|选修/.test(t)) && lines.length < 15) return 'title_page'
    if (/^(目\s*录|Contents|TOC|目次)/i.test(t) && lines.length > 5) return 'toc'
    const dotsCount = (t.match(/[.…]{4,}/g) || []).length
    const pageNumCount = (t.match(/\b\d+\s*$/m) || []).length
    if (dotsCount > 3 && lines.length > 5 && pageNumCount > lines.length * 0.3) return 'toc'
    if (/^(复习题|习题|练习\s*[题卷]|检测|单元测试|综合练习|思考题)/.test(t)) return 'exercise'
    const exerciseKeywords = (t.match(/习题|练习|复习题|试一试/gi) || []).length
    if (exerciseKeywords >= 3 && lines.length < 15) return 'exercise'
    if (/^第[\d一二三四五六七八九十百]+章[\s]*复习题/.test(t)) return 'exercise'
    if (/^附\s*录/i.test(t) || /^参考[答案|文献]/.test(t) || /^(后记|跋)/.test(t)) return 'appendix'
    if (/^(索引|参考文献|主要参考)/.test(t)) return 'reference'

    // ★ 外来文字符检测：中文文档中出现大量外来文字符（泰文/阿拉伯文/缅甸文等）
    // 说明是地图/图表图例被 pdfjs 误提取，不应归类为正文
    const foreignCheck = this.detectForeignScriptNoise(t)
    if (foreignCheck.ratio > 0.02) return 'noise'

    // ★★ 统计级图表噪声检测：不依赖 Unicode 黑名单
    // 检测 pdfjs 提取的"伪文本"（中文极低+符号极高+Unicode块混杂）
    const chartNoiseCheck = this.detectPdfTextNoise(t)
    if (chartNoiseCheck.isNoise) return 'noise'

    return 'body'
  }

  /**
   * 标准化文本结构。
   *
   * 目标：将任意来源（pdf-parse / pdfjs / OCR / docx）的提取文本
   * 统一为段落级结构，确保 chunkText() 能正确分块。
   *
   * 解决的核心问题：
   *   pdfjs 输出通常无换行（0 double-newline）→ chunkText 无法分割；
   *   pdf-parse 输出有换行但无段落标记。
   *
   * 策略（无损优先级）：
   *   1. 在句子边界（。！？）后插入段落级换行（仅在缺少断行时）
   *   2. 隔离章节标题（第X章、第X节、数字标题）
   *   3. 隔离编号列表（1. 2. 3.）
   *   4. 压缩多余空白
   */
  private normalizeStructure(text: string): string {
    if (!text || text.length < 50) return text
    let t = text

    // ─── 0. 判断是否融合文本（pdfjs/OCR的典型输出） ───
    const newlineCount = (t.match(/\n/g) || []).length
    const isFused = newlineCount < 5 || (t.length / Math.max(newlineCount, 1)) > 300

    // ─── 0.5 判断是否为结构化文本（docx/txt/md 等已有段落结构） ───
    // 结构化文本特征：有合理的段落分隔（双换行）
    const doubleNewlineCount = (t.match(/\n\s*\n/g) || []).length
    const isWellStructured = doubleNewlineCount >= 3 && (t.length / Math.max(doubleNewlineCount, 1)) < 2000

    if (isFused) {
      // 融合文本：在自然断句处插入换行
      // 在句号/问号/感叹号/分号后，后跟大写字母/中文数字/章节模式时插入 \n\n
      t = t.replace(/([。！？；：])\s*(?=[一二三四五六七八九十\dA-Z《（「『\"\"])/g, '$1\n\n')
      // 英文句点后跟中文 → 断句（增强：中英混排场景）
      t = t.replace(/([.!?])\s*(?=[一-鿿＀-￯一二三四五六七八九十])/g, '$1\n\n')
      // 英文句点后跟大写字母
      t = t.replace(/([.!?])\s+(?=[A-Z0-9\"\"])/g, '$1\n\n')
      // 编号项目前换行（"1." "2." 等）
      t = t.replace(/(\d+)[\.、](\s+)/g, '\n$1.$2')
    }

    // ─── 0.7 保护表格行（含2个以上竖线或制表符的行不拆分） ───
    // 标记表格行：替换临时占位符，末尾恢复
    const tableLines: string[] = []
    t = t.replace(/^.*?\|.*?\|.*$/gm, (match) => {
      tableLines.push(match)
      return `__TABLE_LINE_${tableLines.length - 1}__`
    })

    // ─── 1. 隔离章节标题 — 仅对融合文本或结构不够好的文本执行 ───
    if (!isWellStructured) {
      // "第X章" / "第X节" / "第X单元" / "Unit X" / "Lesson X"
      t = t.replace(/(第[\d一二三四五六七八九十百]+[章节篇课单元部])\s*/g, '\n\n$1\n')
      t = t.replace(/(Unit|Lesson|Chapter)\s+\d+/gi, '\n\n$&\n')
    }
    // 带圆圈的编号（① ② ③ …→ 转为文本行）— 通用处理
    t = t.replace(/[①②③④⑤⑥⑦⑧⑨⑩]/g, m => ({'①':'1.','②':'2.','③':'3.','④':'4.','⑤':'5.','⑥':'6.','⑦':'7.','⑧':'8.','⑨':'9.','⑩':'10.'})[m] || m)

    // ─── 2. 隔离编号列表 — 仅对融合文本执行 ───
    if (!isWellStructured) {
      t = t.replace(/\n(\d+)[\.、](?!\d)/g, '\n\n$1.') // 数字编号前加段落隔断
      // 中文编号 "一、" "二、" "三、" → 隔离
      t = t.replace(/\n([一二三四五六七八九十]+)[、]/g, '\n\n$1、')
      // 增强：括号编号 "(1)" "(2)" "1)" "2)" 等
      t = t.replace(/\n([\(（]?\d+[\)）]\.?)\s*/g, '\n\n$1 ')
      // 字母编号 "a." "b." "(a)" "(b)"
      t = t.replace(/\n([\(（][a-zA-Z][\)）]\.?)\s*/g, '\n\n$1 ')
    }

    // ─── 3. 隔离表头/章节标记行 — 仅对融合文本执行 ───
    if (!isWellStructured) {
      t = t.replace(/^(.{2,50}?)[\s]*[。．:：]\s*$/gm, '$1。\n')
    }

    // ─── 4. 清理多余空行 ───
    t = t.replace(/\n{4,}/g, '\n\n')     // 最多2个换行 = 段落分隔
    t = t.replace(/^\n+/, '')             // 开头空格
    t = t.replace(/\n{3,}[ \t]*\n{3,}/g, '\n\n')  // 空白行混多余

    // ─── 5. 压缩段落内空白（保留段落间的双换行） ───
    const lines = t.split('\n')
    const normalized: string[] = []
    // ★ 保护填空下划线
    const nlBlankLines: Array<{ ph: string; orig: string }> = []
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i]
      line = line.replace(/(_{3,}|——{2,}|─{2,}|\*{3,})/g, (m) => {
        const ph = `__NLBLANK_${nlBlankLines.length}__`
        nlBlankLines.push({ ph, orig: m })
        return ph
      })
      lines[i] = line
    }
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      // 段落间隔行（空行） → 保留
      if (line === '') {
        normalized.push('')
        continue
      }
      // 段内连续空格 → 单个空格（保护填空标记）
      normalized.push(line.replace(/\s+/g, ' '))
    }
    // 恢复填空下划线
    for (let i = 0; i < normalized.length; i++) {
      for (const bl of nlBlankLines) {
        normalized[i] = normalized[i].replace(bl.ph, bl.orig)
      }
    }
    // 移除连续空行
    const result: string[] = []
    let prevEmpty = false
    for (const line of normalized) {
      if (line === '') {
        if (!prevEmpty) { result.push(''); prevEmpty = true }
      } else {
        result.push(line); prevEmpty = false
      }
    }

    let output = result.join('\n').trim()

    // ★ 后处理：移除残留在段内的内容水印
    // 水印在 cleanLine 中按整行清除，但如果与文本合并成段落，
    // normalizeStructure 后的段落内可能残留。用全局替换兜底。
    output = output.replace(/\.?\s*精选文档\s*\.?\s*/g, '')

    // ★ 恢复表格行
    output = output.replace(/__TABLE_LINE_(\d+)__/g, (_, idx) => tableLines[parseInt(idx)] || '')

    return output
  }

  /**
   * ★ 外来文字符检测 — 检测中文文档中不应出现的非CJK/非拉丁文字符。
   *
   * 安全名单（不检测）：
   *   - 基本拉丁字母 (A-Z a-z)
   *   - 数字 (0-9)
   *   - CJK统一汉字 + 扩展
   *   - 常用全角标点（，。！？；：、""''（）《》【】—…·）
   *   - 数学符号（+-=×÷≤≥≈±√∞∫）
   *   - 物理/化学单位（℃℉Ωμ°²³）
   *   - 希腊字母（α-ωΑ-Ω — 物理/数学常用）
   *
   * 检测范围：南亚/东南亚/中东/组合变音/私有区/替换字符
   *
   * @returns { count, ratio, types }  count=外来文字符总数，ratio=占比，types=按脚本分类
   */
  private detectForeignScriptNoise(text: string): { count: number; ratio: number; types: Record<string, number> } {
    if (!text || text.length < 5) return { count: 0, ratio: 0, types: {} }

    // 南亚/东南亚文字（中文文档中不应出现）
    const FOREIGN_SCRIPTS: Array<{ name: string; re: RegExp }> = [
      { name: 'thai', re: /[฀-๿]/g },
      { name: 'tibetan', re: /[ༀ-࿿]/g },
      { name: 'myanmar', re: /[က-႟]/g },
      { name: 'khmer', re: /[ក-៿]/g },
      { name: 'lao', re: /[຀-໿]/g },
      { name: 'malayalam', re: /[ഀ-ൿ]/g },
      { name: 'tamil', re: /[஀-௿]/g },
      { name: 'telugu', re: /[ఀ-౿]/g },
      { name: 'kannada', re: /[ಀ-೿]/g },
      { name: 'sinhala', re: /[඀-෿]/g },
      { name: 'bengali', re: /[ঀ-৿]/g },
      { name: 'gurmukhi', re: /[਀-੿]/g },
      { name: 'gujarati', re: /[઀-૿]/g },
      { name: 'oriya', re: /[଀-୿]/g },
      // 中东文字
      { name: 'arabic', re: /[؀-ۿ]/g },
      { name: 'syriac', re: /[܀-ݏ]/g },
      { name: 'hebrew', re: /[֐-׿]/g },
      // 组合变音标记（叠加在字母上）
      { name: 'combiningMarks', re: /[̀-ͯ]/g },
      // 替换/代理/私有区
      { name: 'replacement', re: /�/g },
      { name: 'surrogate', re: /[\uD800-\uDFFF]/g },
      { name: 'privateUse', re: /[-]/g },
      // 第二波：pdfjs 图表地图残留
      { name: 'cherokee', re: /[Ꭰ-᏿]/g },
      { name: 'balinese', re: /[ᬀ-᭿]/g },
      { name: 'cyrillic', re: /[Ѐ-ӿ]/g },       // 全套西里尔（含标准+扩展）
      { name: 'devanagari', re: /[ऀ-ॿ]/g },     // 天城文（印度地名残留）
      { name: 'ethiopic', re: /[ሀ-፼]/g },
      { name: 'sundanese', re: /[ᮀ-ᮿ]/g },
      { name: 'tifinagh', re: new RegExp('[' + String.fromCodePoint(0x2D00) + '-' + String.fromCodePoint(0x2D7F) + ']', 'g') },
      { name: 'batak', re: new RegExp('[' + String.fromCodePoint(0x1BC0) + '-' + String.fromCodePoint(0x1BFF) + ']', 'g') },          // 巴塔克文
      { name: 'hanunoo', re: new RegExp('[' + String.fromCodePoint(0x1720) + '-' + String.fromCodePoint(0x173F) + ']', 'g') },        // 哈努诺文
      // { name: 'letterlike', re: /[℀-⅏]/g } // REMOVED - legitimate in physics,     // 类字母符号
      // { name: 'modifier', re: /[ˀ-˿]/g } // REMOVED - legitimate in physics,        // 修饰字母
      // { name: 'mathOps', re: /[∀-⋿]/g } // REMOVED - legitimate in physics,         // 数学运算符
    ]

    const types: Record<string, number> = {}
    let total = 0

    for (const { name, re } of FOREIGN_SCRIPTS) {
      const matches = text.match(re)
      if (matches && matches.length > 0) {
        const count = matches.length
        types[name] = count
        total += count
      }
    }

    return {
      count: total,
      ratio: total / text.length,
      types,
    }
  }

  /**
   * 行级质量评分（0=完全噪音，1=完全可读）
   * 基于中文密度、符号比例、行长度合理性综合评分
   */
  private scoreLineQuality(line: string): number {
    if (!line || line.length < 2) return 0

    const len = line.length

    // 1. 中文密度（核心指标，中文文档预期 >30%）
    const cjkChars = (line.match(/[一-鿿㐀-䶿]/g) || []).length
    const cjkRatio = cjkChars / len

    // 2. 可读标点密度
    const readablePunct = (line.match(/[，。！？；：、""''（）《》—…·,.!?;:()\-]/g) || []).length
    const punctRatio = readablePunct / len

    // 3. 异常字符比例（私有区、控制字符、杂项符号 + 外来文字符）
    const abnormalChars = (line.match(/[\x00-\x08\x0B\x0C\x0E-\x1F\uD800-\uDFFF￰-￿-]/g) || []).length
    // 外来文字符（泰文/阿拉伯文等中文文档不应出现的脚本）
    const foreignChars = (line.match(/[฀-๿ༀ-࿿က-႟ក-៿຀-໿ഀ-ൿ஀-௿ఀ-౿ಀ-೿඀-෿ঀ-৿਀-੿઀-૿଀-୿؀-ۿ܀-ݏ֐-׿Ꭰ-᏿ᬀ-᭿Ѐ-ӿሀ-፼ᮀ-ᮿⴰ-⵿ऀ-ॿᰀ-᷿ᜀ-ᜟ]/g) || []).length
    const totalAbnormal = abnormalChars + foreignChars
    const abnormalRatio = totalAbnormal / len

    // 4. 数字/字母占比（纯技术行降分，混排合理）
    const alphaNum = (line.match(/[a-zA-Z0-9]/g) || []).length
    const alphaNumRatio = alphaNum / len

    // 5. 行长度合理性（过短或过长都降分）
    const lengthScore = len < 10 ? 0.3 : len > 2000 ? 0.5 : 1.0

    // 综合评分
    let score = 0
    score += cjkRatio * 0.40        // 中文占比权重最高
    score += punctRatio * 0.10       // 标点符号
    score += (1 - abnormalRatio) * 0.25  // 异常字符惩罚
    score += Math.min(alphaNumRatio, 0.5) * 0.10  // 字母数字（封顶0.5）
    score += lengthScore * 0.15      // 长度合理性

    return Math.max(0, Math.min(1, score))
  }

  /**
   * ★★ 统计级 PDF 图表噪声检测 — 不依赖 Unicode 黑名单。
   *
   * pdfjs 从地图/图表提取的"伪文本"具有以下统计特征：
   *   - 中文密度极低 (< 20%) — 因为主要是数字、百分号、图例符号
   *   - Unicode 块混杂度极高 — 一段文本混用 5+ 种不同脚本
   *   - 数字+百分号密度高 (> 40%) — 饼图/柱状图图例
   *   - 缺乏完整句子结构 — 没有句号/逗号分隔的完整句子
   *
   * 安全边界（不误判）：
   *   - 物理/数学公式虽然数字+符号密度高，但中文密度通常 > 30%
   *   - 纯英文文档虽然中文密度低，但 ASCII 字母密度 > 70%
   *   - 表格数据虽然结构化，但通常行间有可识别的表头中文
   *
   * 使用方式：
   *   1. 在 cleanLine 之后对每行调用 → 标记噪声行
   *   2. 在 classifyPage 中对整页调用 → 降级 pageType
   *   3. 在 inferChunkContentType 中对整块调用 → 降级 contentType
   *
   * @returns { isNoise: boolean; score: number; reasons: string[] }
   */
  private detectPdfTextNoise(text: string): { isNoise: boolean; score: number; reasons: string[] } {
    if (!text || text.length < 10) return { isNoise: true, score: 1, reasons: ['文本过短'] }

    const reasons: string[] = []
    const len = text.length

    // ─── 特征 1: 中文密度（核心指标） ───
    const cjkCount = (text.match(/[一-鿿]/g) || []).length
    const cjkRatio = cjkCount / len

    // ─── 特征 2: ASCII 字母密度（英文/公式） ───
    const asciiLetterCount = (text.match(/[A-Za-z]/g) || []).length
    const asciiRatio = asciiLetterCount / len

    // ─── 特征 3: 数字 + 百分号密度（图表图例典型特征） ───
    const digitCount = (text.match(/\d/g) || []).length
    const percentCount = (text.match(/%/g) || []).length
    const digitPercentRatio = (digitCount + percentCount) / len

    // ─── 特征 4: 已知安全字符密度 ───
    const safeChars = (text.match(/[一-鿿A-Za-z0-9\s，。！？；：、""''（）《》【】—…·,.!?;:()\-+×÷=]/g) || []).length
    const safeRatio = safeChars / len
    const unsafeRatio = 1 - safeRatio

    // ─── 特征 5: Unicode 块数量（统计块数而非具体范围） ───
    const blocks = new Set<string>()
    for (let i = 0; i < text.length; i++) {
      const cp = text.charCodeAt(i)
      if (cp <= 0x007F) { blocks.add('ascii'); continue }
      if (cp >= 0x4E00 && cp <= 0x9FFF) { blocks.add('cjk'); continue }
      if (cp >= 0x3000 && cp <= 0x303F) { blocks.add('cjk_punct'); continue }
      if (cp >= 0xFF00 && cp <= 0xFFEF) { blocks.add('fullwidth'); continue }
      const highByte = cp >> 8
      if (highByte >= 0x04 && highByte <= 0x05) blocks.add('cyrillic_greek')
      else if (highByte >= 0x09 && highByte <= 0x0D) blocks.add('south_asia')
      else if (highByte >= 0x0E && highByte <= 0x1B) blocks.add('se_asia')
      else if (highByte >= 0x1C && highByte <= 0x1F) blocks.add('se_asia2')
      else if (highByte >= 0x20) blocks.add('higher_plane')
      else blocks.add('other_' + highByte.toString(16))
    }
    const blockCount = blocks.size

    // ─── 综合评分 ───
    let score = 0
    score += Math.min(cjkRatio * 2, 0.4)
    score += Math.min(safeRatio * 1.5, 0.3)
    score -= Math.min(blockCount * 0.03, 0.15)
    score -= Math.min(digitPercentRatio * 0.2, 0.1)
    score = Math.max(0, Math.min(1, score))

    // ─── 规则判断 ───
    if (cjkRatio < 0.1 && asciiRatio < 0.3 && len > 20) {
      reasons.push(`中文密度极低(${(cjkRatio * 100).toFixed(0)}%)`)
    }
    if (unsafeRatio > 0.3 && cjkRatio < 0.3) {
      reasons.push(`不安全字符比例高(${(unsafeRatio * 100).toFixed(0)}%)`)
    }
    if (blockCount >= 4 && cjkRatio < 0.4) {
      reasons.push(`Unicode块混杂(${blockCount}种)`)
    }
    if (percentCount >= 3 && cjkRatio < 0.3 && digitPercentRatio > 0.3) {
      reasons.push(`连续百分比+低中文(${(digitPercentRatio * 100).toFixed(0)}%数字符号)`)
    }

    const isNoise = score < 0.4 && reasons.length >= 1

    return { isNoise, score, reasons }
  }

  /**
   * 清洗单行/单页文本。
   * 按优先级清理：乱码字符 → 噪音标记 → 页眉页脚 → 冗余空白
   */
  private cleanLine(text: string): string {
    if (!text || text.length < 2) return ''

    let t = text

    // ─── 1. 移除不可见/控制字符（保留换行和常见标点） ───
    // 全面覆盖 C0/C1/Cf 类 + 孤立代理对 + 零宽字符 + 替换字符区
    t = t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\x9F]/g, '')
    t = t.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '')
    t = t.replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1')
    t = t.replace(/[￰-￿]/g, '')
    // 零宽/不可见字符（U+200B-U+200F, U+2028-U+202F, U+FEFF 等）
    t = t.replace(new RegExp('[\u200B-\u200F\u2028-\u202F\uFEFF]', 'g'), '')

    // ─── 2. 私有区字符 + 杂项符号 ───
    t = t.replace(/[-]/g, '')

    // ─── 2.5 ★ 移除中文文档中不应出现的外来文字符（泰文/阿拉伯文/缅甸文等）
    // 这些字符通常来自 pdfjs 提取地图/图表图例，非中文文档的有效内容。
    // 安全：不移除拉丁字母、数字、全角标点、CJK统一汉字、希腊字母（物理常用）、数学符号。
    t = t.replace(/[฀-๿]/g, '')     // 泰文
    t = t.replace(/[ༀ-࿿]/g, '')     // 藏文
    t = t.replace(/[က-႟]/g, '')     // 缅甸文
    t = t.replace(/[ក-៿]/g, '')     // 高棉文
    t = t.replace(/[຀-໿]/g, '')     // 老挝文
    t = t.replace(/[ഀ-ൿ]/g, '')     // 马拉雅拉姆文
    t = t.replace(/[஀-௿]/g, '')     // 泰米尔文
    t = t.replace(/[ఀ-౿]/g, '')     // 泰卢固文
    t = t.replace(/[ಀ-೿]/g, '')     // 卡纳达文
    t = t.replace(/[඀-෿]/g, '')     // 僧伽罗文
    t = t.replace(/[ঀ-৿]/g, '')     // 孟加拉文
    t = t.replace(/[਀-੿]/g, '')     // 古木基文
    t = t.replace(/[઀-૿]/g, '')     // 古吉拉特文
    t = t.replace(/[଀-୿]/g, '')     // 奥里亚文
    t = t.replace(/[؀-ۿ]/g, '')     // 阿拉伯文
    t = t.replace(/[܀-ݏ]/g, '')     // 叙利亚文
    t = t.replace(/[֐-׿]/g, '')      // 希伯来文
    // ★ 注意：不移除U+0300-U+036F组合变音标记！它们用于拼音声调（āáǎà）、IPA等
    // 用定向清除替代：只移除可能出现的零宽/控制类组合字符
    // ★ 第二波：pdfjs 图表/地图残留的更多非拉丁脚本
    t = t.replace(/[Ꭰ-᏿]/g, '')     // 切罗基文 U+13A0-U+13FF（图表数字标签残留）
    t = t.replace(/[ᬀ-᭿]/g, '')     // 巴厘文 U+1B00-U+1B7F（东南亚地图地名残留）
    t = t.replace(/[Ӑ-ӿ]/g, '')     // 西里尔扩展 U+0400-U+04FF（俄语地图标注残留）
    t = t.replace(/[ሀ-፼]/g, '')     // 埃塞俄比亚文 U+1200-U+137F
    t = t.replace(/[ᮀ-ᮿ]/g, '')     // 巽他文 U+1B80-U+1BBF
    t = t.replace(new RegExp('[' + String.fromCodePoint(0x2D00) + '-' + String.fromCodePoint(0x2D7F) + ']', 'g'), '')     // 提非纳文 U+2D30-U+2D7F（地图标注残留）
    // ★ 第三波：继续补充 pdfjs 字体映射残留（已在前两轮漏掉的脚本）
    t = t.replace(/[Ѐ-ӿ]/g, '')     // 西里尔全套 U+0400-U+04FF（原漏了标准西里尔字符）
    t = t.replace(/[ऀ-ॿ]/g, '')     // 天城文(Devanagari) U+0900-U+097F（印度地名残留）
    t = t.replace(new RegExp('[' + String.fromCodePoint(0x1BC0) + '-' + String.fromCodePoint(0x1BFF) + ']', 'g'), '')     // 巴塔克文(Batak) U+1BC0-U+1BFF（印尼地名残留）
    t = t.replace(new RegExp('[' + String.fromCodePoint(0x1720) + '-' + String.fromCodePoint(0x173F) + ']', 'g'), '')     // 哈努诺文(Hanunoo) U+1720-U+173F（菲律宾地名残留）
     // 类字母符号(Letterlike) U+2100-U+214F（pdfjs数字标签残留）
     // 修饰字母(Modifier) U+02B0-U+02FF（音标残留）
     // 数学运算符(Math Operators) U+2200-U+22FF（图表公式残留）
    t = t.replace(/[᷀-᷿]/g, '')     // 组合用半记号 U+1DC0-U+1DFF

    // ─── 2.6 ★ 通用图表噪声线清理：数字% + 混杂字符模式
    // 针对 pdfjs 从饼图/柱状图提取的 "0 10% 20% ℁䛺% ˗30% Х44%" 模式
    t = t.replace(/\d+%\s*[^\d%\s.,、，。；;：:\dA-Za-z一-鿿]{1,10}\s*\d+%/g, (match) => {
      // 仅保留数字和百分号，移除中间的混杂噪声
      return match.replace(/[^\d%\s]/g, ' ').replace(/\s+/g, ' ').trim()
    })
    // ★ 修正：不移除CJK扩展A区字符（U+3400-U+4DBF），它们包含数千合法汉字
    // 字符级别的图表噪声已由正则 /[℁˗]/g 和行级过滤处理
    // 单个噪声字符定向移除（不属于任何完整脚本块，但对中文文档无意义）
    t = t.replace(/[℁˗]/g, '')
    

    // ─── 3. 移除方框/空白占位字符 ───
    // PDF 字体缺失时常见的 □ ■ ▢ ▣ ▤ ▥ ▦ ▧ ▨ ▩ 等
    t = t.replace(/[■-◿⬚-⭕✀-➿⟰-⟿⠀-⣿⬀-⯿⃐-⃿︀-️]/g, '')

    // ─── 4. 移除已知的元数据噪音行 ───
    // ISBN/定价/出版社/印刷信息/举报电话/价格批准文号
    // 以及内容水印（精选文档等）
    const noisePatterns = [
      /^ISBN[\s:：]*[\d\-X]+/i,
      /^定价[：:]\s*[\d.]+元/,
      /^价格批准[编序]*[号:：].*/,
      /举报电话[：:]\s*\d+/,
      /^\d+[\s-]*\d+[\s-]*\d+[\s-]*\d+[\s-]*\d+$/,  // 纯电话号码行
      /^绿\s*色\s*印\s*刷\s*产\s*品/,
      /^\d{2}\s*元$/,
      /^[：:]\s*$/,
      /^[·•※★☆◆◇◎●]+$/,
      /^[\s\d]+[÷×=+\-*/()]+[\s\d]+$/, // 纯数学符号行（仅行内无中文非数字）
      /^[\s\d\-.%°C°F℃℉①②③④⑤⑥⑦⑧⑨⑩]+$/,  // 纯数字/符号行
      /^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]+$/,
      /^\.\s*精选文档\s*\.$/m,  // 内容水印
      /^精选文档\s*$/m,
      /^[\s\d\-X×/\\]+$/,              // 纯数字/符号行
      /^[-]+$/,                     // 私有区字符行
      /^扫描\s*[\d]*\s*完$/m,          // 扫描标记
      /^[\s\-—]*\d+\s*[\-—]*[\s\-—]*\d+[\s\-—]*$/, // 双页码 "12-34"
    ]
    for (const pattern of noisePatterns) {
      t = t.replace(pattern, '')
    }

    // ─── 5. 移除页眉/页脚/页码 ───
    // 常见模式: "— 1 —" / "第1页 / 共100页" / "页码:1/100"
    const headerFooterPatterns = [
      /^—+\s*\d+\s*—+$/m,           // — 123 —
      /^第?\s*\d+\s*页?\s*[/|]\s*\d+\s*页?$/m,  // 第1页/共100页
      /^\d+\s*[/|]\s*\d+$/m,         // 1/100
      /^页码[：:]\s*\d+[/|]\d+$/m,
      /^[-—]\s*\d+\s*[-—]$/m,       // - 1 - / — 1 —
      /^\d+\s*[-—]\s*\d+$/m,
    ]
    for (const pattern of headerFooterPatterns) {
      t = t.replace(pattern, '')
    }

    // ─── 6. 合并行内异常空白 ───
    // PDF 字体提取常产生:  "定  价：7.69元" → "定价：7.69元"
    // 但保留段落间的正常换行
    // ★ 保护填空下划线（___）和横线（——）：替换为临时占位符
    const blankLines: Array<{ placeholder: string; original: string }> = []
    t = t.replace(/_{3,}|——{2,}|─{2,}/g, (match) => {
      const ph = `__BLANK_${blankLines.length}__`
      blankLines.push({ placeholder: ph, original: match })
      return ph
    })

    t = t.replace(/(\S)\s{3,}(\S)/g, '$1 $2')  // 3+空格变1个
    t = t.replace(/\s{2,}\n/g, '\n')            // 行尾多余空白
    t = t.replace(/\n{4,}/g, '\n\n')            // 过多空行压缩

    // ─── 6.5 保护英文缩写中的撇号（don't → don 't 修复） ───
    t = t.replace(/([a-zA-Z])\s+'([a-zA-Z])/g, '$1\'$2')

    // ─── 7. 移除只有噪音字符的残留行 ───
    t = t.split('\n')
      .map(line => line.trim())
      .filter(line => {
        if (!line) return false
        // ★ 保护含填空标记、音标、缩写、数字+内容组合的行
        if (/__BLANK_\d+__/.test(line)) return true
        if (/^[\d.]+[。]?$/.test(line) && line.length > 2) return true
        // ★ 降低质量过滤阈值，保留更多习题/填空内容
        if (this.scoreLineQuality(line) < 0.08) return false
        // 行中可读字符比例 > 20% 才保留（降低保护填空和音标）
        const readable = line.replace(/[一-鿿㐀-䶿a-zA-Z0-9,.!?;:，。！？；：、""''（）()《》【】—–ˈˌːʒʃθðŋɡæɪɑʌɔɛʊəɒʌʔˈˌˑˠˡ˧'ʳʴʵ]/g, '')
        const readableRatio = 1 - (readable.length / Math.max(line.length, 1))
        return readableRatio > 0.2
      })
      .join('\n')

    // ★ 恢复填空下划线
    for (const bl of blankLines) {
      t = t.replace(bl.placeholder, bl.original)
    }

    return t.trim()
  }

  /**
   * ★★ 真实质量评分：基于正文页占比。
   * qualityStatus = 1 (PASS) | 2 (WARN) | 3 (FAIL)
   */
  private assessTextQuality(
    result: ParseResult,
    fileName: string,
    docType: DocumentType,
  ): { status: 1 | 2 | 3; issues: string[]; bodyRatio: number; noiseRatio: number; garbledRatio: number; foreignRatio: number } {
    const issues: string[] = []
    const fullText = result.fullText || ''
    const pages = result.contents || []
    const pageCount = result.pageCount || 1

    const pageTypes: Record<string, number> = {}
    for (const p of pages) {
      const pt = p.pageType || 'body'
      pageTypes[pt] = (pageTypes[pt] || 0) + 1
    }
    const bodyCount = pageTypes['body'] || 0
    const noiseCount = pageTypes['noise'] || 0
    const copyrightCount = pageTypes['copyright'] || 0
    const titleCount = pageTypes['title_page'] || 0

    const bodyRatio = bodyCount / Math.max(pageCount, 1)
    const noiseRatio = noiseCount / Math.max(pageCount, 1)

    const garbledChars = fullText.match(/[��￾￿-■-◿⬚-⭕]|&[#a-zA-Z0-9]+;/g)
    const garbledCount = garbledChars ? garbledChars.length : 0
    const garbledRatio = garbledCount / Math.max(fullText.length, 1)

    // ★ 外来文字符比例检测
    const foreignCheck = this.detectForeignScriptNoise(fullText)
    const foreignRatio = foreignCheck.ratio

    const hasChapter = /第[一二三四五六七八九十\d百]+[章节篇]/.test(fullText)

    if (fullText.length < 200) issues.push(`总字符仅 ${fullText.length}`)
    if (garbledRatio > 0.2) issues.push(`乱码比例过高(${(garbledRatio * 100).toFixed(1)}%)`)
    if (foreignRatio > 0.02) issues.push(`外来文字符占比(${(foreignRatio * 100).toFixed(1)}%)`)
    if (bodyRatio < 0.3 && pageCount > 10) issues.push(`正文占比仅 ${(bodyRatio * 100).toFixed(0)}%`)
    if (noiseRatio > 0.8) issues.push(`噪音占比过高(${(noiseRatio * 100).toFixed(0)}%)`)
    if (copyrightCount + titleCount > pageCount * 0.3) issues.push(`版权/封面页过多(${copyrightCount + titleCount}/${pageCount})`)
    if (docType === 'textbook' && !hasChapter && pageCount > 20) issues.push(`教材文档未检测到章节标题`)

    let status: 1 | 2 | 3 = 1
    if (issues.length >= 3 || garbledRatio > 0.2 || (bodyRatio < 0.3 && pageCount > 10)) status = 3
    else if (issues.length >= 1 || garbledRatio > 0.1 || bodyRatio < 0.6 || noiseRatio > 0.2 || foreignRatio > 0.05) status = 2

    return { status, issues, bodyRatio, noiseRatio, garbledRatio, foreignRatio }
  }

  // ═══ Helpers ═══

  private isScannedPdf(result: ParseResult): boolean {
    if (!result.pageCount || result.pageCount < 3) return false
    const ft = result.fullText
    // 总字符太少 → 扫描件
    if (ft.trim().length < result.pageCount * 10) return true

    // 即使剩余页面文字很多，也不能掩盖大量空白页。
    // 否则扫描版教材可能只保留尾部有文本层的几十页，却被当成完整教材。
    const pagesWithContent = result.contents.filter(c => c.content.length > 50).length
    if (result.pageCount > 10 && pagesWithContent < result.pageCount * 0.5) return true

    if (ft.trim().length >= result.pageCount * 50) return false
    return false
  }

  /**
   * ★ 统一清理文档解析产物（幂等保证）
   * 在重新解析前清除全部旧数据，避免历史数据累积。
   */
  private async clearDocumentParseArtifacts(docId: number): Promise<void> {
    await this.prisma.documentOutline.deleteMany({ where: { documentId: docId } })
    await this.prisma.documentBlock.deleteMany({ where: { documentId: docId } })
    await this.prisma.documentContent.deleteMany({ where: { documentId: docId } })
    await this.prisma.knowledgeChunk.deleteMany({ where: { documentId: docId } })
    this.logger.log(`[Parser] Cleared old parse artifacts for doc ${docId}`)
  }

  private async markFail(docId: number, reason: string) {
    await this.prisma.knowledgeDocument.update({
      where: { id: docId },
      data: { chunkStatus: 3, totalChunks: 0, qualityStatus: 3, qualityCheckedAt: new Date(), failureReason: reason },
    })
  }

  private async syncKbChunkCount(kbId: number): Promise<void> {
    const agg = await this.prisma.knowledgeChunk.aggregate({
      where: { document: { knowledgeBaseId: kbId } },
      _count: true,
    })
    await this.prisma.knowledgeBase.update({
      where: { id: kbId },
      data: { totalChunks: agg._count, parseStatus: agg._count > 0 ? 2 : 0 },
    })
  }

  private async autoEmbed(docId: number) {
    try {
      await this.embedder.embedDocument(docId)
    } catch (e: any) {
      this.logger.warn(`[Parser] Auto-embed failed: ${e.message}`)
    }
  }

  /**
   * ★★ 生成标准化预览文本 — 用于前端"格式化预览"展示。
   *
   * 从清洗/分类后的 ParseResult 中：
   * 1. 过滤封面/版权/噪音页（保留正文/练习/附录/目录）
   * 2. 按原始阅读顺序重组
   * 3. 添加章节/练习/附录等结构化标记
   * 4. 段落空白标准化
   */
  private generatePreviewText(result: ParseResult, docType: DocumentType): string {
    const contents = result.contents || []
    if (contents.length === 0) return result.fullText || ''

    // ─── Step 1: 过滤噪音页，保留有阅读价值的内容 ───
    const KEEP_TYPES = new Set(['body', 'exercise', 'appendix', 'reference', 'toc'])
    const filtered = contents.filter(c => {
      if (c.pageType && KEEP_TYPES.has(c.pageType)) return true
      // 未分类的段落（如 docx/txt/md 的 PARAGRAPH）也保留
      if (!c.pageType && c.content.trim().length > 20) return true
      return false
    })

    if (filtered.length === 0) {
      // 极端情况：全被过滤了（如只有封面+版权），回退到完整文本
      return result.fullText || ''
    }

    // ─── Step 2: 按原始顺序重组，构建预览段落 ───
    const previewParagraphs: string[] = []
    let lastType: string | undefined

    for (const c of filtered) {
      const text = c.content.trim()
      if (!text) continue

      const currentType = c.pageType || 'body'

      // 不同类型之间添加分隔标记
      if (currentType !== lastType && previewParagraphs.length > 0) {
        if (currentType === 'exercise') {
          previewParagraphs.push('')
          previewParagraphs.push('【练习/习题】')
          previewParagraphs.push('')
        } else if (currentType === 'appendix') {
          previewParagraphs.push('')
          previewParagraphs.push('【附录/参考答案】')
          previewParagraphs.push('')
        } else if (currentType === 'reference') {
          previewParagraphs.push('')
          previewParagraphs.push('【参考资料】')
          previewParagraphs.push('')
        } else if (currentType === 'toc') {
          previewParagraphs.push('')
          previewParagraphs.push('【目录】')
          previewParagraphs.push('')
        } else if (currentType === 'body' && lastType === 'exercise') {
          previewParagraphs.push('')
          previewParagraphs.push('【正文】')
          previewParagraphs.push('')
        }
      }
      lastType = currentType

      previewParagraphs.push(text)
    }

    // ─── Step 3: 段落标准化 ───
    let preview = previewParagraphs.join('\n')

    // 压缩连续空行（最多保留1个空行 = 段落分隔）
    preview = preview.replace(/\n{3,}/g, '\n\n')
    // 行首行尾空白
    preview = preview.trim()
    // 确保以换行结尾（方便前端逐行渲染）
    if (!preview.endsWith('\n')) preview += '\n'

    return preview
  }

  /**
   * ★★ 从 DocumentContent 记录生成预览文本（API 层使用）。
   * 与 generatePreviewText 逻辑一致，但输入是 DB 记录而非 ParseResult。
   * 历史文件和新文件都通过此方法获得一致的预览效果。
   */
  generatePreviewFromContents(contents: Array<{
    content: string
    metadata?: Record<string, any> | null
    contentType?: string
    sortOrder?: number
  }>, fileName?: string): string {
    if (!contents || contents.length === 0) return ''

    // ─── Step 1: 解析 metadata 中的 pageType + 外来文字符过滤 ───
    const KEEP_TYPES = new Set(['body', 'exercise', 'appendix', 'reference', 'toc'])
    const FOREIGN_THRESHOLD = 0.02 // 外来文 >2% 则过滤（历史文档兼容）
    const filtered = contents.filter(c => {
      const text = (c.content || '').trim()
      if (!text || text.length < 10) return false
      const meta = c.metadata || {}
      const pageType = meta.pageType || ''
      // ★ 历史文档兼容：即使 pageType 标记为 body，但如果该页有大量外来文字符，
      //   说明是地图/图表噪音，不应进入预览
      const foreignCheck = this.detectForeignScriptNoise(text)
      if (foreignCheck.ratio > FOREIGN_THRESHOLD) return false
      // ★★ 统计级图表噪声检测：历史文档中残留的 pdfjs 图表伪文本
      const chartNoiseCheck = this.detectPdfTextNoise(text)
      if (chartNoiseCheck.isNoise) return false
      if (pageType && KEEP_TYPES.has(pageType)) return true
      if (!pageType && text.length > 20) return true
      return false
    })

    if (filtered.length === 0) {
      return contents.map(c => c.content).filter(Boolean).join('\n') || ''
    }

    // ─── Step 2: 按 sortOrder 排序 ───
    filtered.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))

    // ─── Step 3: 构建预览段落（与 generatePreviewText 一致） ───
    const previewParagraphs: string[] = []
    let lastType: string | undefined

    for (const c of filtered) {
      const text = (c.content || '').trim()
      if (!text) continue

      const meta = c.metadata || {}
      const currentType = (meta.pageType as string) || 'body'

      if (currentType !== lastType && previewParagraphs.length > 0) {
        if (currentType === 'exercise') { previewParagraphs.push(''); previewParagraphs.push('【练习/习题】'); previewParagraphs.push('') }
        else if (currentType === 'appendix') { previewParagraphs.push(''); previewParagraphs.push('【附录/参考答案】'); previewParagraphs.push('') }
        else if (currentType === 'reference') { previewParagraphs.push(''); previewParagraphs.push('【参考资料】'); previewParagraphs.push('') }
        else if (currentType === 'toc') { previewParagraphs.push(''); previewParagraphs.push('【目录】'); previewParagraphs.push('') }
        else if (currentType === 'body' && lastType === 'exercise') { previewParagraphs.push(''); previewParagraphs.push('【正文】'); previewParagraphs.push('') }
      }
      lastType = currentType
      previewParagraphs.push(text)
    }

    let preview = previewParagraphs.join('\n')
    preview = preview.replace(/\n{3,}/g, '\n\n').trim()
    if (!preview.endsWith('\n')) preview += '\n'
    return preview
  }

  /**
   * 公开方法：对纯文本执行分块，返回 string[]。
   * 供 knowledge-admin.service.saveDocumentContent() 等外部调用使用。
   */
  chunkText(text: string): string[] {
    if (!text || text.trim().length === 0) return []
    // 构建一个临时的 ParseResult 来复用 buildChunksWithTypes
    const tempResult: ParseResult = {
      fullText: text,
      contents: [{
        type: 'PARAGRAPH',
        sectionIndex: 0,
        content: text,
      }],
    }
    return this.buildChunksWithTypes(tempResult, 'other').map(c => c.content)
  }

  /**
   * ★★ 构建带 contentType metadata 的 chunk 列表。
   */
  private buildChunksWithTypes(result: ParseResult, docType: DocumentType): Array<{ content: string; metadata: Record<string, any> }> {
    const paragraphs = result.fullText.split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length > 0)
    if (paragraphs.length === 0) return []

    const totalChars = paragraphs.reduce((s, p) => s + p.length, 0)
    const isShortDoc = totalChars < 5000
    let rawChunks: string[] = []

    if (isShortDoc) {
      for (const para of paragraphs) {
        if (para.length > 800) rawChunks.push(...this.forceSplit(para, 800))
        else rawChunks.push(para)
      }
      rawChunks = this.mergeSmallChunks(rawChunks, 200)
    } else {
      const MAX = 1200, MIN = 200
      let current = '', currentLineCount = 0
      for (const para of paragraphs) {
        const isHeading = this.isSectionHeading(para)
        if (isHeading && current.length > 0 && currentLineCount > 1) {
          rawChunks.push(current.trim()); current = para + '\n'; currentLineCount = 1
        } else if (current.length + para.length > MAX && current.length >= MIN) {
          rawChunks.push(current.trim()); current = para + '\n'; currentLineCount = 1
        } else {
          current += (current.length > 0 ? '\n\n' : '') + para; currentLineCount++
        }
      }
      if (current.trim().length > 0) rawChunks.push(current.trim())
      rawChunks = this.mergeSmallChunks(rawChunks, 300)
    }

    // ★★★ 章节边界强制分割 ★★★
    {
      const chPat = /第[一二三四五六七八九十百零]+章/g
      const splitList: string[] = []
      for (const r of rawChunks) {
        const matches = [...r.matchAll(chPat)]
        const uniqueChs = [...new Set(matches.map(m => m[0]))]
        if (uniqueChs.length >= 2) {
          const firstCh = matches[0][0]
          const secondPos = matches.find(m => m[0] !== firstCh)?.index
          if (secondPos !== undefined && secondPos > 0) {
            const p1 = r.substring(0, secondPos).trim()
            const p2 = r.substring(secondPos).trim()
            if (p1) splitList.push(p1)
            if (p2) splitList.push(p2)
          } else { splitList.push(r) }
        } else { splitList.push(r) }
      }
      rawChunks = splitList
    }

    // ★ Post-process: guaranteed hard split — no chunk > 1500 chars
    const FINAL_MAX = 1500
    const finalChunks: string[] = []
    for (let i = 0; i < rawChunks.length; i++) {
      if (rawChunks[i].length > FINAL_MAX) {
        for (let pos = 0; pos < rawChunks[i].length; pos += FINAL_MAX) {
          const seg = rawChunks[i].substring(pos, pos + FINAL_MAX).trim()
          if (seg) finalChunks.push(seg)
        }
      } else {
        finalChunks.push(rawChunks[i])
      }
    }
    rawChunks = finalChunks

    return rawChunks.map((chunk, idx) => {
      const cType = this.inferChunkContentType(chunk, idx, rawChunks.length, docType)
      return {
        content: chunk,
        metadata: {
          index: idx,
          total: rawChunks.length,
          contentType: cType,
          documentType: docType,
          format: result.formatInfo?.parserVersion || 'pdf',
        },
      }
    })
  }
  private inferChunkContentType(chunk: string, idx: number, total: number, docType: DocumentType): ChunkContentType {
    const t = chunk.trim()
    if (t.length < 30) return 'noise'
    const exerciseScore = (t.match(/习题|练习|复习题|[练测考]题|试一试|做一做|思考题/gi) || []).length
    if (exerciseScore >= 3 && t.length < 600) return 'exercise'
    if (/^第[\d一二三四五六七八九十百]+章[\s]*复习题/.test(t)) return 'exercise'
    if (/^参考[答案|文献]|参考答案/.test(t) || t.startsWith('答案') && t.length < 500) return 'reference'
    if (/^(后记|跋|索引|主要参考)/.test(t) && t.length < 300) return 'reference'
    // ★ 外来文字符检测：chunk 中外来文 >2% 降级为 noise，不进入 RAG 正文检索
    const foreignCheck = this.detectForeignScriptNoise(t)
    if (foreignCheck.ratio > 0.02) return 'noise'
    // ★★ 统计级图表噪声检测：不依赖 Unicode 黑名单
    const chartNoiseCheck = this.detectPdfTextNoise(t)
    if (chartNoiseCheck.isNoise) return 'noise'
    return 'body'
  }

  /**
   * 判断一段文本是否为章节标题。
   */
  private isSectionHeading(text: string): boolean {
    if (!text || text.length > 120) return false
    if (/^第[一二三四五六七八九十\d百]+[章节篇课单元部]/.test(text)) return true
    if (/^\d+[\.、]/.test(text)) return true
    if (/^[一二三四五六七八九十]+[、]/.test(text)) return true
    if (/^(Unit|Lesson|Chapter|Section)\s+\d/i.test(text)) return true
    if (/^(复习|习题|练习|综合|实验|专题|附录)/.test(text)) return true
    if (text.length > 5 && text === text.toUpperCase() && /[A-Z]{3,}/.test(text) && /[A-Za-z]/.test(text)) return true
    return false
  }

  /**
   * 强制分割超长段落（章节标题优先 -> 句点 -> 字符退避）。
   */
  private forceSplit(text: string, maxLen: number): string[] {
    // 策略1: 章节标题分割
    const headingSplit = text.split(/(?=\n\d+[\.、]|\n第[一二三四五六七八九十\d百]+[章节篇])/)
    if (headingSplit.length > 2) {
      const p: string[] = []
      let cur = ''
      for (const seg of headingSplit) {
        if (!seg.trim()) continue
        if (cur.length + seg.length > maxLen && cur.length > 200) {
          p.push(cur.trim()); cur = seg
        } else { cur += (cur ? '\n\n' : '') + seg }
      }
      if (cur.trim().length > 0) p.push(cur.trim())
      if (p.length > 1) return p
    }

    // 策略2: 句点分割
    const parts: string[] = []
    const sentences = text.split(/(?<=[。！？；：.!?])\s*/)
    let current = ''
    for (const s of sentences) {
      if (!s.trim()) continue
      if (current.length + s.length > maxLen && current.length > 100) {
        parts.push(current.trim())
        current = s
      } else {
        current += s
      }
    }
    if (current.trim().length > 0) parts.push(current.trim())

    // 策略3: 字符退避（只要 text > maxLen 就强制分割）
    if (parts.length <= 1 && text.length > maxLen) {
      const sub: string[] = []
      let pos = 0
      while (pos < text.length) {
        let end = Math.min(pos + maxLen, text.length)
        if (end < text.length) {
          const dotPos = text.lastIndexOf('。', end)
          if (dotPos > pos + Math.floor(maxLen * 0.5)) end = dotPos + 1
          else {
            const nlPos = text.lastIndexOf('\n', end)
            if (nlPos > pos + Math.floor(maxLen * 0.5)) end = nlPos + 1
          }
        }
        sub.push(text.substring(pos, end).trim())
        pos = end
      }
      return sub.filter(s => s.length > 0)
    }
    return parts
  }

  /**
   * 合并太小的尾段到前一个 chunk。
   */
  private mergeSmallChunks(chunks: string[], minLen: number): string[] {
    if (chunks.length <= 1) return chunks
    const result = [...chunks]
    for (let i = result.length - 1; i >= 1; i--) {
      if (result[i].length < minLen) {
        result[i - 1] += '\n\n' + result[i]
        result.splice(i, 1)
      }
    }
    return result
  }

  /**
   * ★ 从 DocumentBlock 构建大纲（英文教材 Unit 模式）
   * 当文本大纲提取失败时，用已分类的 blocks 生成
   */
  private buildOutlineFromBlocks(
    blocks: Array<{ blockType: string; content: string; normalizedContent?: string; blockIndex?: number }>,
    fileName: string,
  ): any[] {
    const entries: any[] = [];
    const seenUnits = new Set<string>();
    const chnMap: Record<string, number> = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '百': 100 };

    for (const b of blocks) {
      const bt = typeof b.blockType === 'string' ? b.blockType : (b as any).blockType;
      if (bt === 'copyright' || bt === 'header_footer') continue;
      const content = b.normalizedContent || b.content || '';
      const trimmed = content.trim();
      if (/视觉中国|供图|（局部）|〔清〕/.test(trimmed) && trimmed.length < 60) continue;

      // ★ 在内容任意位置搜索中文章节/单元标记（去掉了^锚点）
      const cnRe = /第([一二三四五六七八九十百\d]+)(单元|章|篇)/;
      const cnMatch = trimmed.match(cnRe);
      if (cnMatch) {
        const numStr = cnMatch[1];
        const unitType = cnMatch[2];
        let num = 0;
        if (/^\d+$/.test(numStr)) num = parseInt(numStr);
        else num = chnMap[numStr] || 0;
        if (num < 1 || num > 30) continue;

        const afterLabel = trimmed.substring(cnMatch.index! + cnMatch[0].length).trim();
        let title = afterLabel.replace(/^[。，、：\s]*/, '').replace(/\s*\d+\s*$/, '').trim();
        if (/[一-鿿]/.test(title)) title = title.replace(/\s+/g, '');
        const key = num + ':' + unitType;
        if (!seenUnits.has(key)) {
          seenUnits.add(key);
          entries.push({
            chapterNo: num,
            chapterLabel: '第' + numStr + unitType,
            chapterTitle: title || '',
            sections: [],
            sourceText: trimmed.substring(cnMatch.index!, cnMatch.index! + 60),
            confidence: 'high' as const,
          });
        }
      }

      // ★ 英文模式（必须从行首开始匹配）
      const enRe = /^(Unit|Lesson|Chapter)\s+(\d+)/i;
      const enMatch = trimmed.match(enRe);
      if (enMatch) {
        const num = parseInt(enMatch[2]!);
        if (num < 1 || num > 30) continue;
        const key = 'en:' + num;
        if (!seenUnits.has(key)) {
          seenUnits.add(key);
          const title = trimmed.substring(enMatch[0].length).replace(/^[\s\.、]+/, '').trim();
          entries.push({
            chapterNo: num,
            chapterLabel: enMatch[1] + ' ' + num,
            chapterTitle: title || '',
            sections: [],
            sourceText: trimmed.substring(0, 80),
            confidence: 'high' as const,
          });
        }
      }
    }

    entries.sort((a: any, b: any) => a.chapterNo - b.chapterNo);
    // Dedup by chapterNo (unique constraint @@unique([documentId, chapterNo]))
    const deduped: any[] = [];
    const seenNos = new Set<number>();
    for (const e of entries) {
      if (!seenNos.has(e.chapterNo)) {
        seenNos.add(e.chapterNo);
        deduped.push(e);
      }
    }
    return deduped;
  }

}
