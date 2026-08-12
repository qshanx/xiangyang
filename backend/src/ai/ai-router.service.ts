import { Injectable, Logger } from '@nestjs/common'
import * as fs from 'fs'
import * as path from 'path'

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

/**
 * AiRouterService — 统一AI路由中心
 *
 * 职责：
 * - 统一入口：student.service → AiRouterService → LLM
 * - 附件解析：文档/表格/图片的统一处理入口
 * - 模型路由：按附件类型自动选择处理链路
 * - 降级策略：增强模型不可用时，静默降级到 DeepSeek
 *
 * 核心原则：
 * - DeepSeek 是唯一必需模型
 * - 视觉模型（Gemini/GPT-4o/Qwen-VL）均为可选
 * - 任何增强模型缺失或异常时，自动降级且对用户透明
 */
@Injectable()
export class AiRouterService {
  private readonly logger = new Logger(AiRouterService.name)

  constructor() {}

  /**
   * 解析附件并构建富文本 user message
   * 不依赖任何外部模型。文档/表格离线解析，图片降级为文字引导。
   */
  async parseAttachments(attachments: AttachmentInfo[]): Promise<{
    parsed: ParsedContent[]
    textSections: string[]
  }> {
    const parsed: ParsedContent[] = []
    const textSections: string[] = []

    for (const att of attachments) {
      const filePath = this.resolveFilePath(att.url)

      switch (att.type) {
        case 'word': {
          const text = await this.parseDocx(filePath)
          const truncated = text.length > 8000 ? text.substring(0, 8000) + '...（文档过长，已截断）' : text
          parsed.push({ type: 'word', content: truncated, name: att.fileName })
          textSections.push(`以下是一份文档（${att.fileName}）的内容：\n${truncated}`)
          break
        }
        case 'txt': {
          const text = this.parseTxt(filePath)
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
        case 'image': {
          // Phase26-B-1: OCR 提取图片文字
          let imageText = ''
          let imageWarnings: string[] = []
          try {
            const result = await this.analyzeImage(att)
            if (result.text && result.text.trim().length > 0) {
              imageText = result.text
              imageWarnings = result.warnings
            } else {
              imageWarnings = ['未能识别出图片中的文字内容']
            }
          } catch (e: any) {
            this.logger.warn(`[AiRouter] 图片OCR失败: ${e.message}`)
            imageWarnings = ['图片文字识别失败']
          }
          const questionPrompt = this.buildImageQuestionText(imageText, imageWarnings, att.fileName)
          parsed.push({ type: 'image', content: questionPrompt, name: att.fileName })
          textSections.push(questionPrompt)
          break
        }
        case 'pdf': {
          // PDF — 本阶段暂不支持解析，仅回显
          parsed.push({ type: 'pdf', content: '', name: att.fileName })
          textSections.push(`用户上传了一个PDF文件（${att.fileName}）。PDF解析功能还在开发中，请转成Word或截图后重新上传。`)
          break
        }
      }
    }

    return { parsed, textSections }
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
      const hasDoc = parsed.some(p => p.type === 'word' || p.type === 'txt')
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
    // url 格式: /uploads/chat/xxx.jpg
    // 服务器路径: {project_root}/uploads/chat/xxx.jpg
    const relativePath = url.replace(/^\//, '')
    return path.resolve(__dirname, '../../', relativePath)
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
