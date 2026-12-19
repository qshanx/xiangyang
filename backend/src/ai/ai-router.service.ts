import { LlmService } from '../rag/llm.service'
import { Injectable, Logger, BadRequestException } from '@nestjs/common'
import * as fs from 'fs'
import * as path from 'path'
import { isPrivateChatImageUrl, readPrivateChatImage } from '../student/chat-attachment-upload'

const mammoth = require('mammoth')
const { createWorker } = require('tesseract.js')

export interface AttachmentInfo {
  type: 'image' | 'pdf' | 'word' | 'excel' | 'csv' | 'txt'
  url: string
  fileName: string
  mimeType: string
  size?: number
}

export interface ParsedContent {
  type: string
  content: string
  name?: string
}

/** Parses documents locally and passes original chat images to GLM. */
@Injectable()
export class AiRouterService {
  private readonly logger = new Logger(AiRouterService.name)

  constructor(private readonly llm: LlmService) {}

  /**
   * 解析附件并构建富文本 user message
   * 文档离线解析；原图交给 GLM，识别失败不能伪装成已读图片。
   */
  async parseAttachments(attachments: AttachmentInfo[], signal?: AbortSignal, ownerId?: number,
    readPdf?: (url: string) => Promise<string>): Promise<{
    parsed: ParsedContent[]
    textSections: string[]
  }> {
    const parsed: ParsedContent[] = []
    const textSections: string[] = []

    signal?.throwIfAborted()
    const images = attachments.filter(att => att.type === 'image')
    if (images.length) {
      const inputs = await Promise.all(images.map(att => isPrivateChatImageUrl(att.url)
        ? readPrivateChatImage(ownerId, att.url) : this.readChatImage(att)))
      const recognition = await this.llm.recognizeChatImages(inputs, signal)
      const content = `【图片识别结果】\n${recognition}`
      parsed.push({ type: 'image', content })
      textSections.push(content)
    }

    for (const att of attachments) {
      signal?.throwIfAborted()
      switch (att.type) {
        case 'word': {
          const text = await this.parseDocx(this.resolveFilePath(att.url))
          const truncated = text.length > 8000 ? text.substring(0, 8000) + '...（文档过长，已截断）' : text
          parsed.push({ type: 'word', content: truncated, name: att.fileName })
          textSections.push(`以下是一份文档（${att.fileName}）的内容：\n${truncated}`)
          break
        }
        case 'txt': {
          const text = this.parseTxt(this.resolveFilePath(att.url))
          const truncated = text.length > 8000 ? text.substring(0, 8000) + '...（文档过长，已截断）' : text
          parsed.push({ type: 'txt', content: truncated, name: att.fileName })
          textSections.push(`以下是一份文档（${att.fileName}）的内容：\n${truncated}`)
          break
        }
        case 'excel':
        case 'csv': {
          // 表格解析 — 安装 xlsx 后启用
          parsed.push({ type: 'table', content: '', name: att.fileName })
          textSections.push(`用户上传了一份表格文件（${att.fileName}）。表格解析功能需要安装依赖后启用。`)
          break
        }
        case 'image': break // Already recognized together, preserving image order.
        case 'pdf': {
          if (!readPdf) throw new BadRequestException('请在学习教练中重新打开 PDF 后提问。')
          const content = await readPdf(att.url)
          parsed.push({ type: 'pdf', content, name: att.fileName })
          textSections.push('【PDF 学习材料】\n' + content + '\n【材料结束】')
          break
        }
      }
    }

    return { parsed, textSections }
  }

  private readChatImage(att: AttachmentInfo): { mimeType: string; data: Buffer } {
    // Only legacy chat-upload filenames; never turn arbitrary attachment URLs into local file reads.
    if (!/^\/uploads\/chat\/\d+-\d+\.(png|jpe?g|webp)$/i.test(att.url)) {
      throw new BadRequestException('请重新上传 PNG、JPEG 或 WebP 图片。')
    }
    const filePath = path.join(__dirname, '../../', att.url.slice(1))
    let data: Buffer
    try {
      const stat = fs.lstatSync(filePath)
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size === 0 || stat.size > 10 * 1024 * 1024) throw new Error('invalid_image')
      data = fs.readFileSync(filePath)
    } catch { throw new BadRequestException('图片不存在或超过 10MB，请重新上传。') }
    const mimeType = data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'image/png'
      : data[0] === 255 && data[1] === 216 && data[2] === 255 ? 'image/jpeg'
      : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : ''
    if (!mimeType) throw new BadRequestException('图片格式无效，请重新上传 PNG、JPEG 或 WebP 图片。')
    return { mimeType, data }
  }

  /**
   * 构建发送给 DeepSeek 的完整 user message
   * 包含：附件解析内容 + 用户问题，降级提示不暴露模型名称
   */
  buildEnrichedQuestion(question: string, parsed: ParsedContent[], textSections: string[]): string {
    const parts: string[] = []

    // 先放附件解析内容
    if (textSections.length > 0) {
      parts.push(...textSections)
    }

    // 再放用户问题
    if (question && question.trim()) {
      parts.push(`用户问题：${question.trim()}`)
    } else if (textSections.length > 0) {
      // 只有附件没有文字时，根据附件类型生成默认引导
      // Phase26-B-1: 如果图片已通过OCR提取了文字内容(textSections含【图片识别结果】)，跳过默认引导
      const hasImage = parsed.some(p => p.type === 'image')
      const hasDoc = parsed.some(p => p.type === 'word' || p.type === 'txt' || p.type === 'pdf')
      const hasTable = parsed.some(p => p.type === 'table')
      const imageHasOcr = textSections.some(s => s.includes('【图片识别结果】'))
      if (hasImage && !hasDoc && !hasTable && !imageHasOcr) {
        parts.push('请你看看这张图片，识别其中的内容并给我讲解。')
      } else if (hasDoc && !hasImage && !hasTable) {
        parts.push('我上传了一份文档，请你看看文档中的内容，帮我讲解里面的题目或知识点。')
      } else if (hasDoc && hasImage) {
        parts.push('我上传了文档和图片，请你结合这些内容给我讲解。')
      }
    }

    return parts.join('\n\n')
  }

  /**
   * 解析 .docx 文件为纯文本
   */
  private async parseDocx(filePath: string): Promise<string> {
    try {
      if (!fs.existsSync(filePath)) return '（文件未找到）'
      const result = await mammoth.extractRawText({ path: filePath })
      return result.value || '（文档内容为空）'
    } catch (e: any) {
      this.logger.warn(`[AiRouter] docx解析失败: ${e.message}`)
      return '（文档解析失败）'
    }
  }

  /**
   * 解析 .txt 文件为纯文本
   * 支持编码：UTF-8（含 BOM）、GBK/GB2312（Windows 中文默认编码）
   */
  private parseTxt(filePath: string): string {
    try {
      if (!fs.existsSync(filePath)) return '（文件未找到）'
      const buffer = fs.readFileSync(filePath)

      // 1. 去掉 UTF-8 BOM（﻿）
      let text: string
      if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
        text = buffer.toString('utf8', 3)
      } else {
        text = buffer.toString('utf8')
      }

      // 2. 检查是否包含大量替换字符（�），是则用 GBK 重新解码
      const badCount = (text.match(/�/g) || []).length
      const badRatio = badCount / Math.max(text.length, 1)
      if (badCount > 0 && badRatio > 0.01) {
        try {
          text = new TextDecoder('gbk').decode(buffer)
        } catch {
          // GBK 解码失败，保留原始 UTF-8 结果
        }
      }

      return text || '（文档内容为空）'
    } catch (e: any) {
      this.logger.warn(`[AiRouter] txt解析失败: ${e.message}`)
      return '（文件读取失败）'
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // Phase26-B-1: 图片 OCR
  // ═══════════════════════════════════════════════════════════════

  /** OCR 超时（毫秒） */
  private readonly OCR_TIMEOUT = 25000

  /**
   * 分析图片：OCR 提取文字 + 结构化输出
   * 不抛出异常，OCR 失败时返回空文本 + 友好警告
   */
  async analyzeImage(attachment: AttachmentInfo): Promise<{ text: string; confidence: number; warnings: string[] }> {
    const filePath = this.resolveFilePath(attachment.url)
    if (!fs.existsSync(filePath)) {
      return { text: '', confidence: 0, warnings: ['图片文件未找到，请重新上传'] }
    }
    const stat = fs.statSync(filePath)
    if (stat.size > 10 * 1024 * 1024) {
      return { text: '', confidence: 0, warnings: ['图片文件过大，请压缩后上传'] }
    }
    const result = await this.extractImageText(filePath)
    if (!result.text || result.text.trim().length === 0) {
      return { text: '', confidence: 0, warnings: ['未能识别出图片中的文字内容'] }
    }
    const warnings: string[] = []
    if (result.confidence < 60) {
      warnings.push('图片文字识别完整性有限')
    }
    return { text: result.text, confidence: result.confidence, warnings }
  }

  /**
   * 执行 Tesseract.js OCR
   * 设置有超时，超时或异常时返回空结果
   */
  private async extractImageText(filePath: string): Promise<{ text: string; confidence: number }> {
    const worker = await createWorker('chi_sim+eng')
    try {
      // 设置超时
      const result = await Promise.race([
        worker.recognize(filePath),
        new Promise<null>((_, reject) => setTimeout(() => reject(new Error('OCR_TIMEOUT')), this.OCR_TIMEOUT)),
      ])
      if (!result) throw new Error('OCR 返回空')
      const { data } = result
      // 清理文本：去掉多余空行，压缩连续换行
      const cleaned = (data.text || '').replace(/\n{3,}/g, '\n\n').trim()
      return { text: cleaned, confidence: (data.confidence || 0) / 100 }
    } catch (e: any) {
      if (e.message === 'OCR_TIMEOUT') {
        this.logger.warn('[AiRouter] OCR 超时(25s)')
      } else {
        this.logger.warn(`[AiRouter] OCR 识别失败: ${e.message}`)
      }
      return { text: '', confidence: 0 }
    } finally {
      await worker.terminate()
    }
  }

  /**
   * 构建图片识别的 prompt 文本，供 DeepSeek 理解上下文
   * 不暴露 OCR/模型等技术细节
   */
  buildImageQuestionText(text: string, warnings: string[], fileName: string): string {
    if (!text || text.trim().length === 0) {
      // 完全识别失败 — 友好兜底
      return `用户上传了一张图片（${fileName}），但图片中的文字内容暂时没有识别清楚。请用友好的语气告诉学生：这张图里的文字我暂时没有识别清楚，你可以换一张更清晰的图片，或者把题目文字发给我，我继续帮你分析。不要提及技术原因。`
    }

    let result = `【图片识别结果】\n文件名：${fileName}\n识别文本：\n${text}\n`

    if (warnings.length > 0) {
      result += '\n注意：以上文字是从图片中提取的，部分内容可能不准确，请根据上下文判断。\n'
    }

    result += '\n【回答要求】学生上传了一张题目图片，以上是OCR识别出的文字。请按以下要求回答：'
    result += '\n1. 先确认识别到的题目内容，简要概括。'
    result += '\n2. 如果题目不完整或有明显识别错误，先友好提醒学生。'
    result += '\n3. 如果题目完整，按Seven老师风格分析考点、分步讲解、给出答案。'
    result += '\n4. 不要提及"图片""OCR""识别""模型""AI"等技术词汇，就当学生是用文字发题一样自然。'
    result += '\n5. 回答简洁清晰，不要长篇大论。'

    return result
  }

  /**
   * 将附件 URL 解析为服务器本地路径
   */
  private resolveFilePath(url: string): string {
    if (!/^\/uploads\/chat\/\d+-\d+\.(?:png|jpe?g|webp|pdf|docx|txt|xlsx|csv)$/i.test(url)) {
      throw new BadRequestException('附件地址无效，请重新上传。')
    }
    return path.resolve(__dirname, '../../', url.slice(1))
  }

  /**
   * Phase26-A: 文档内容预览（公开方法）
   * 根据 URL 自动识别文件类型，返回提取的纯文本
   * 支持：.docx → mammoth 提取纯文本；.txt → 直接读取
   * 不支持：PDF/Excel/图片 → 返回空字符串
   */
  async previewFile(url: string): Promise<string> {
    const filePath = this.resolveFilePath(url)
    const ext = path.extname(url).toLowerCase()

    if (ext === '.docx') {
      return await this.parseDocx(filePath)
    }
    if (ext === '.txt') {
      return this.parseTxt(filePath)
    }

    this.logger.verbose(`[AiRouter] previewFile 不支持的格式: ${ext}`)
    return ''
  }
}
