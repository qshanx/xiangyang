/**
 * OcrService
 *
 * 文档级 OCR 服务 — 调用外部 OCR 服务（poppler + tesseract.js），
 * 接收识别文本后完成分块 → embedding → outline 全链路。
 *
 * 架构：
 *   ┌─────────────┐   HTTP POST /ocr    ┌──────────────────┐
 *   │ NestJS 业务   │ ─────────────────→ │ OCR Service       │
 *   │ (本模块)      │                    │ pdftoppm + tesseract│
 *   │              │ ←──────────────── │                   │
 *   │ 接收文本      │    JSON {text}     │ Linux / Container │
 *   │ → chunk       │                    └──────────────────┘
 *   │ → embedding   │
 *   │ → outline     │
 *   └─────────────┘
 *
 * 环境变量：
 *   OCR_SERVICE_URL — OCR 服务地址（默认 http://localhost:3090/ocr）
 *   不设置时使用回退：提示用户上传文本版 PDF
 */
import { Injectable, Logger } from '@nestjs/common'
import { Inject } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as crypto from 'crypto'
import * as http from 'http'
import * as https from 'https'
import { OutlineService } from '../outline/outline.service'
import { EmbeddingService } from '../rag/embedding.service'
import { BlockifyService } from '../blockify/blockify.service'
import { splitOcrPages } from './ocr-pages.util'
import { readPhotoImageLayout, type PhotoImageLayout } from './photo-image-layout'

@Injectable()
export class OcrService {
  private readonly logger = new Logger(OcrService.name)
  private readonly OCR_SERVICE_URL: string
  private readonly PHOTO_LAYOUT_SERVICE_URL: string
  private readonly OCR_TIMEOUT_MS: number

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly outlineService: OutlineService,
    private readonly embedder: EmbeddingService,
    private readonly blockifyService: BlockifyService,
  ) {
    this.OCR_SERVICE_URL = process.env.OCR_SERVICE_URL || ''
    this.PHOTO_LAYOUT_SERVICE_URL = process.env.PHOTO_LAYOUT_SERVICE_URL || this.OCR_SERVICE_URL
    this.OCR_TIMEOUT_MS = Math.max(60_000, Number(process.env.OCR_TIMEOUT_MS) || 1_800_000)
    if (this.OCR_SERVICE_URL) {
      this.logger.log(`[OcrService] OCR 服务地址: ${this.OCR_SERVICE_URL}`)
    } else {
      this.logger.warn('[OcrService] OCR_SERVICE_URL 未设置，OCR 功能不可用。配置后启用自动 OCR。')
    }
  }

  /**
   * 只读取拍题文字位置，不写文档、知识库或学习事实。
   */
  async recognizeImageLayout(image: { mimeType: string; data: Buffer }, signal?: AbortSignal): Promise<PhotoImageLayout | null> {
    const result = await this.requestImageLayout(image, '1', signal)
    return result ? readPhotoImageLayout(result.layout) : null
  }

  async recognizeAngleChoiceLayouts(image: { mimeType: string; data: Buffer }, signal: AbortSignal): Promise<PhotoImageLayout[]> {
    const result = await this.requestImageLayout(image, 'angle_choices', signal)
    if (!Array.isArray(result?.layouts) || result.layouts.length > 3) return []
    return result.layouts.flatMap(value => {
      const layout = readPhotoImageLayout(value)
      return layout ? [layout] : []
    })
  }

  private async requestImageLayout(image: { mimeType: string; data: Buffer }, mode: '1' | 'angle_choices', signal?: AbortSignal): Promise<{ layout?: unknown; layouts?: unknown } | null> {
    signal?.throwIfAborted()
    if (!this.PHOTO_LAYOUT_SERVICE_URL || !['image/png', 'image/jpeg', 'image/webp'].includes(image.mimeType) || image.data.length > 10 * 1024 * 1024) return null
    const controller = new AbortController()
    const cancel = () => controller.abort(signal?.reason)
    signal?.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(() => controller.abort(), 20000)
    try {
      const form = new FormData()
      const extension = image.mimeType === 'image/jpeg' ? 'jpg' : image.mimeType.slice(6)
      form.set('file', new Blob([new Uint8Array(image.data)], { type: image.mimeType }), `question.${extension}`)
      const response = await fetch(this.PHOTO_LAYOUT_SERVICE_URL, { method: 'POST', body: form, headers: { 'x-xiangyang-photo-layout': mode }, redirect: 'error', signal: controller.signal })
      if (!response.ok) return null
      const bytes = await response.arrayBuffer()
      if (bytes.byteLength > 2 * 1024 * 1024) return null
      const value = JSON.parse(Buffer.from(bytes).toString('utf8'))
      return value?.success === true && value.pages === 1 ? value : null
    } catch {
      signal?.throwIfAborted()
      return null
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel) }
  }

  /** 对文档执行 OCR、分块和知识库写入；拍题坐标读取不进入此链路。 */
  async ocrDocument(
    docId: number,
    stagedResult?: { success: boolean; text: string; pages: number; error?: string },
  ): Promise<{
    success: boolean
    pagesProcessed: number
    textLength: number
    chunksCreated: number
    error?: string
  }> {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) return { success: false, pagesProcessed: 0, textLength: 0, chunksCreated: 0, error: '文档不存在' }
    if (doc.fileType !== 'pdf') return { success: false, pagesProcessed: 0, textLength: 0, chunksCreated: 0, error: '仅支持 PDF 格式' }

    if (!fs.existsSync(doc.filePath)) {
      return { success: false, pagesProcessed: 0, textLength: 0, chunksCreated: 0, error: '文件未找到' }
    }

    // 检查 OCR 服务是否配置（通过验收的本地候选结果可原子入库，无需二次 OCR）
    if (!stagedResult && !this.OCR_SERVICE_URL) {
      return {
        success: false, pagesProcessed: 0, textLength: 0, chunksCreated: 0,
        error: 'OCR 服务未配置。如需使用自动 OCR，请设置 OCR_SERVICE_URL 环境变量指向 OCR 服务地址。当前可点击"替换"上传文本版 PDF。',
      }
    }

    this.logger.log(`[OcrService] Start OCR for doc ${docId}: ${doc.fileName}`)

    // 1. 调用外部 OCR 服务
    let ocrResult: { success: boolean; text: string; pages: number; error?: string }
    if (stagedResult) {
      ocrResult = stagedResult
    } else {
      try {
        ocrResult = await this.callOcrService(doc.filePath)
      } catch (e: any) {
        return { success: false, pagesProcessed: 0, textLength: 0, chunksCreated: 0, error: `OCR 服务调用失败: ${e.message}` }
      }
    }

    if (!ocrResult.success || !ocrResult.text || ocrResult.text.trim().length < 100) {
      return {
        success: false, pagesProcessed: ocrResult.pages || 0, textLength: (ocrResult.text || '').length, chunksCreated: 0,
        error: ocrResult.error || 'OCR 未能提取到有效文本。请确认 PDF 清晰可读，或上传文本版 PDF。',
      }
    }

    const fullText = ocrResult.text.trim()
    this.logger.log(`[OcrService] OCR result: ${ocrResult.pages} pages, ${fullText.length} chars`)

    // 2a. 清洗文本（复用 parser 层的清洗逻辑）
    const cleanedText = this.cleanText(fullText)
    const beforeLen = fullText.length
    const afterLen = cleanedText.length
    this.logger.log(`[OcrService] Cleaned: ${beforeLen}→${afterLen} chars (${(beforeLen - afterLen)} removed)`)
    if (afterLen < 100) {
      this.logger.warn(`[OcrService] Cleaned text too short (${afterLen} chars), aborting`)
      return {
        success: false, pagesProcessed: ocrResult.pages, textLength: afterLen, chunksCreated: 0,
        error: '清洗后文本过短，可能原始文本质量太差',
      }
    }

    const pageContents = splitOcrPages(cleanedText, ocrResult.pages)

    // 2. ★ 在写库前完成纯计算，避免在事务中执行 OCR/分析。
    const tempResult = {
      fullText: cleanedText,
      contents: pageContents.map((page, index) => ({
        type: 'PAGE' as const,
        pageNumber: page.pageNumber,
        sectionIndex: index,
        content: page.content,
        metadata: { source: 'ocr' },
      })),
      pageCount: ocrResult.pages,
      formatInfo: { parser: 'ocr', parserVersion: 'ocr' },
    }
    const blocks = await this.blockifyService.blockify(tempResult, {
      docType: 'textbook',
      fileName: doc.fileName,
      parser: 'ocr',
      parseVersion: 'v5',
      pageCount: ocrResult.pages,
    })
    const chunkInfos = this.blockifyService.buildChunksFromBlocks(blocks, { docType: 'textbook' })
    const chunks = chunkInfos

    // 3. ★ 解析产物原子替换：任一写入失败都回滚，不会留下“半本教材”。
    await this.prisma.$transaction(async tx => {
      await tx.documentContent.deleteMany({ where: { documentId: docId } })
      await tx.knowledgeChunk.deleteMany({ where: { documentId: docId } })
      await tx.documentBlock.deleteMany({ where: { documentId: docId } })
      await tx.documentOutline.deleteMany({ where: { documentId: docId } })

      await tx.documentContent.createMany({
        data: pageContents.map((page, index) => ({
          documentId: docId,
          knowledgeBaseId: doc.knowledgeBaseId,
          contentType: 'PAGE',
          pageNumber: page.pageNumber ?? null,
          sectionIndex: index,
          content: page.content,
          charCount: page.content.length,
          sortOrder: index,
          metadata: { pageType: 'body', source: 'ocr', ocrPages: ocrResult.pages },
        })),
      })
      await this.blockifyService.saveBlocks(docId, doc.knowledgeBaseId, blocks, tx)
      await tx.knowledgeChunk.createMany({
        data: chunkInfos.map((chunk, index) => ({
          documentId: docId,
          chunkIndex: index,
          content: chunk.content,
          contentHash: crypto.createHash('sha256').update(chunk.content).digest('hex'),
          tokenCount: Math.ceil(chunk.content.length / 1.5),
          metadata: { ...chunk.metadata, ocrGenerated: true, ocrPages: ocrResult.pages },
          blockIdRange: chunk.blockIdRange,
        })),
      })
      await tx.knowledgeDocument.update({
        where: { id: docId },
        data: {
          chunkStatus: 2,
          totalChunks: chunks.length,
          totalPages: ocrResult.pages,
          failureReason: null,
          qualityStatus: 2, // OCR 结果标记 WARN（非完美）
          qualityCheckedAt: new Date(),
        },
      })
    }, { maxWait: 10_000, timeout: 120_000 })

    // 4. 生成语义 embedding（失败时不写入伪向量）
    await this.embedder.embedDocument(docId)

    // 5. ★ 复用 OutlineService 的统一大纲提取（替代 OCR 自有的 extractOutlineSimple）
    if (/教材|教科书|必修|选择性必修/.test(doc.fileName) && cleanedText.length > 1000) {
      try {
        const entries = this.outlineService.extractOutlineFromPages(pageContents.map(page => ({
          pageNumber: page.pageNumber,
          pageType: 'body',
          content: page.content,
        })))
        if (entries.length >= 3) {
          await this.outlineService.saveOutline(docId, entries)
          this.logger.log(`[OcrService] Extracted ${entries.length} chapter outlines via OutlineService`)
        }
      } catch (outlineErr: any) {
        this.logger.warn(`[OcrService] Outline extraction failed: ${outlineErr.message}`)
      }
    }

    this.logger.log(`[OcrService] OCR complete: doc ${docId}, ${chunks.length} chunks`)
    return { success: true, pagesProcessed: ocrResult.pages, textLength: fullText.length, chunksCreated: chunks.length }
  }

  /**
   * Read-only OCR candidate seam for version-private compilation. Unlike
   * ocrDocument it does not delete, create, update, embed, or outline any
   * legacy row; external OCR failures stay a controlled candidate failure.
   */
  async recognizeArtifactCandidate(filePath: string, _fileName: string): Promise<
    | { kind: 'parsed'; candidate: { fullText: string; contents: Array<{ type: string; pageNumber?: number; sectionIndex?: number; content: string; metadata?: Record<string, unknown> }>; pageCount?: number; documentType?: string; parserVersion?: string } }
    | { kind: 'failed'; failureCode: string }
  > {
    if (!this.OCR_SERVICE_URL || !filePath || !fs.existsSync(filePath)) return { kind: 'failed', failureCode: 'OCR_UNAVAILABLE' }
    try {
      const result = await this.callOcrService(filePath)
      const text = this.cleanText(result.text || '')
      if (!result.success || text.length < 100) return { kind: 'failed', failureCode: 'OCR_NO_USABLE_TEXT' }
      const pages = splitOcrPages(text, result.pages)
      return {
        kind: 'parsed',
        candidate: {
          fullText: text,
          contents: pages.map((page, index) => ({ type: 'PAGE', pageNumber: page.pageNumber, sectionIndex: index, content: page.content, metadata: { pageType: 'body', source: 'ocr', ocrPages: result.pages } })),
          pageCount: result.pages,
          documentType: 'textbook',
          parserVersion: 'ocr',
        },
      }
    } catch {
      return { kind: 'failed', failureCode: 'OCR_FAILED' }
    }
  }

  /**
   * 调用外部 OCR 服务（HTTP POST）
   */
  private async callOcrService(filePath: string): Promise<{ success: boolean; text: string; pages: number; error?: string }> {
    const fileBuf = fs.readFileSync(filePath)
    const boundary = `----xiangyang-ocr-${crypto.randomBytes(12).toString('hex')}`
    const prefix = Buffer.from(
      `--${boundary}\r\n`
      + 'Content-Disposition: form-data; name="file"; filename="document.pdf"\r\n'
      + 'Content-Type: application/pdf\r\n\r\n',
    )
    const suffix = Buffer.from(`\r\n--${boundary}--\r\n`)
    const target = new URL(this.OCR_SERVICE_URL)
    const client = target.protocol === 'https:' ? https : http

    const data = await new Promise<any>((resolve, reject) => {
      const req = client.request({
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || undefined,
        path: `${target.pathname}${target.search}`,
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': prefix.length + fileBuf.length + suffix.length,
        },
      }, (res) => {
        const chunks: Buffer[] = []
        res.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8')
          if ((res.statusCode || 500) < 200 || (res.statusCode || 500) >= 300) {
            reject(new Error(`OCR 服务返回 ${res.statusCode}: ${body.substring(0, 200)}`))
            return
          }
          try {
            resolve(JSON.parse(body))
          } catch {
            reject(new Error(`OCR 服务返回无效 JSON: ${body.substring(0, 200)}`))
          }
        })
      })
      req.setTimeout(this.OCR_TIMEOUT_MS, () => req.destroy(new Error(`OCR 服务超时（${this.OCR_TIMEOUT_MS}ms）`)))
      req.on('error', reject)
      req.write(prefix)
      req.write(fileBuf)
      req.end(suffix)
    })

    if (!data.success) {
      return { success: false, text: '', pages: data.pages || 0, error: data.error || 'OCR 服务处理失败' }
    }

    return { success: true, text: data.text || '', pages: data.pages || 0 }
  }

  /**
   * 清洗OCR提取文本：去乱码、去噪音、去页眉页脚、标准化空白。
   * 与 DocumentParserService.cleanLine 逻辑一致。
   */
  private cleanText(text: string): string {
    if (!text || text.length < 2) return ''
    let t = text

    // 移除控制字符/替换字符
    t = t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F��￾￿-]/g, '')
    // 移除方框占位字符
    t = t.replace(/[■-◿⬚-⭕✀-➿⟰-⟿⠀-⣿⬀-⯿⃐-⃿︀-️]/g, '')
    // ★ 移除中文文档中不应出现的外来文字符（与 DocumentParserService.cleanLine 一致）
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
    t = t.replace(/[̀-ͯ]/g, '')      // 组合变音标记
    // ★ 第二波：pdfjs 图表/地图残留（与 DocumentParserService.cleanLine 一致）
    t = t.replace(/[Ꭰ-᏿]/g, '')     // 切罗基文
    t = t.replace(/[ᬀ-᭿]/g, '')     // 巴厘文
    t = t.replace(/[Ӑ-ӿ]/g, '')     // 西里尔扩展
    t = t.replace(/[ሀ-፼]/g, '')     // 埃塞俄比亚文
    t = t.replace(/[ᮀ-ᮿ]/g, '')     // 巽他文
    t = t.replace(new RegExp('[' + String.fromCodePoint(0x2D00) + '-' + String.fromCodePoint(0x2D7F) + ']', 'g'), '')     // 提非纳文
    // ★ 第三波：补充更多 pdfjs 图表残留（与 DocumentParserService.cleanLine 一致）
    t = t.replace(/[Ѐ-ӿ]/g, '')
    t = t.replace(new RegExp('[' + String.fromCodePoint(0x3400) + '-' + String.fromCodePoint(0x4DBF) + ']', 'g'), '')
    t = t.replace(/[℁˗]/g, '')     // 西里尔全套
    t = t.replace(/[ऀ-ॿ]/g, '')     // 天城文
    t = t.replace(new RegExp('[' + String.fromCodePoint(0x1BC0) + '-' + String.fromCodePoint(0x1BFF) + ']', 'g'), '')     // 巴塔克文
    t = t.replace(new RegExp('[' + String.fromCodePoint(0x1720) + '-' + String.fromCodePoint(0x173F) + ']', 'g'), '')     // 哈努诺文
    // t = t.replace(/[℀-⅏]/g, '') // REMOVED     // 类字母符号
    // t = t.replace(/[ˀ-˿]/g, '') // REMOVED     // 修饰字母
    // t = t.replace(/[∀-⋿]/g, '') // REMOVED     // 数学运算符
    // 移除元数据噪音行
    t = t.replace(/^ISBN[\s:：]*[\d\-X]+/gmi, '')
    t = t.replace(/^定价[：:]\s*[\d.]+元/gm, '')
    t = t.replace(/^价格批准[编序]*[号:：].*/gm, '')
    t = t.replace(/举报电话[：:]\s*\d+/g, '')
    t = t.replace(/^绿\s*色\s*印\s*刷\s*产\s*品/gm, '')
    t = t.replace(/^\d{2}\s*元$/gm, '')
    t = t.replace(/^[：:]\s*$/gm, '')
    t = t.replace(/^[·•※★☆◆◇◎●]+$/gm, '')
    t = t.replace(/^[\s\d\-.%°C°F℃℉①②③④⑤⑥⑦⑧⑨⑩]+$/gm, '')
    t = t.replace(/^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]+$/gm, '')
    // 移除页眉页脚/页码
    t = t.replace(/^—+\s*\d+\s*—+$/gm, '')
    t = t.replace(/^第?\s*\d+\s*页?\s*[/|]\s*\d+\s*页?$/gm, '')
    t = t.replace(/^\d+\s*[/|]\s*\d+$/gm, '')
    t = t.replace(/^[-—]\s*\d+\s*[-—]$/gm, '')
    // 合并异常空白
    t = t.replace(/(\S)\s{3,}(\S)/g, '$1 $2')
    t = t.replace(/\s{2,}\n/g, '\n')
    t = t.replace(/\n{4,}/g, '\n\n')
    // 移除噪音行
    t = t.split('\n')
      .map(l => l.trim())
      .filter(l => {
        if (!l) return false
        if (/^---\s*第\s*\d+\s*页\s*---$/.test(l)) return true
        const readable = l.replace(/[一-鿿㐀-䶿a-zA-Z0-9,.!?;:，。！？；：、""''（）()《》【】—–]/g, '')
        const ratio = 1 - (readable.length / Math.max(l.length, 1))
        return ratio > 0.3
      })
      .join('\n')
    return t.trim()
  }

  // ─── 分块 ───
  private chunkText(text: string): string[] {
    const paragraphs = text.split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length > 0)
    const MAX_CHUNK_CHARS = 800, MIN_CHUNK_CHARS = 100, MIN_MERGE_CHARS = 200
    const chunks: string[] = []
    let current = ''
    for (const para of paragraphs) {
      if (current.length + para.length > MAX_CHUNK_CHARS && current.length >= MIN_CHUNK_CHARS) {
        chunks.push(current.trim()); current = para + '\n'
      } else { current += para + '\n' }
    }
    if (current.trim().length > 0) chunks.push(current.trim())
    if (chunks.length > 1) {
      for (let i = chunks.length - 1; i >= 1; i--) {
        if (chunks[i].length < MIN_MERGE_CHARS) { chunks[i - 1] += '\n' + chunks[i]; chunks.splice(i, 1) }
      }
    }
    return chunks
  }

  // ─── 章节提取 ───
  private extractOutlineSimple(fullText: string): any[] {
    const NUM_MAP: Record<string, number> = {
      '一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,
      '十一':11,'十二':12,'十三':13,'十四':14,'十五':15,'十六':16,'十七':17,'十八':18,'十九':19,'二十':20,
    }
    function parseCn(ch: string): number | null {
      if (NUM_MAP[ch] !== undefined) return NUM_MAP[ch]
      if (/^十[一二三四五六七八九]$/.test(ch)) return 10 + (NUM_MAP[ch[1]] || 0)
      return null
    }
    const seen = new Set<number>()
    const entries: any[] = []
    const re = /第([一二三四五六七八九十二十三十]+)章\s*([^\n]+)/g
    let m
    while ((m = re.exec(fullText)) !== null) {
      const n = parseCn(m[1]); const t = m[2].trim()
      if (n && t && !seen.has(n)) {
        seen.add(n)
        entries.push({ chapterNo: n, chapterLabel: `第${m[1]}章`, chapterTitle: t.replace(/^[※★\s]+/, '').trim(), sections: [], sourceText: m[0], confidence: /习题|复习|※|★/.test(t) ? 'medium' : 'high' })
      }
    }
    entries.sort((a: any, b: any) => a.chapterNo - b.chapterNo)
    return entries
  }
}
