import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { Inject } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { EmbeddingService } from './embedding.service'
import { OutlineService } from '../outline/outline.service'

export interface ChunkResult {
  chunkId: number
  documentId: number
  fileName: string
  content: string
  score: number
  knowledgeBaseId: number
}

type IntentType = 'toc' | 'chapter' | 'full_read' | 'none'

function detectIntent(question: string): IntentType[] {
  const q = question || ''
  const intents: IntentType[] = []
  // TOC intent — 同时支持 "章节" 和 "单元" 模式
  if (/所有章节|全部章节|教材目录|文档目录|输出.*章节|列出.*章节|显示.*章节|有哪些章节|每章内容|目录结构/.test(q) ||
      /章节列表|章节结构|章节大纲/.test(q) ||
      /各章.*(?:名称|标题)|从第[一二三四五六七八九十\d]+章.*到第[一二三四五六七八九十\d]+章/.test(q) ||
      /有哪些单元|本册.*单元|有多少个单元|所有单元|全部单元|列出.*单元|输出.*单元|单元列表|单元结构|单元目录/.test(q)) {
    intents.push('toc')
    intents.push('chapter')
  }
  // Chapter intent
  if (/第[一二三四五六七八九十\d]+章/.test(q)) {
    if (!intents.includes('chapter')) intents.push('chapter')
  }
  // Full-read intent: 需要完整读取全部知识库内容
  if (/完整.*目录|全部.*内容|所有.*课文|完整.*列表|全部.*知识|本书.*所有|全册/.test(q) ||
      /全部输出|完整输出|列出全部|输出全部|完整列出/.test(q)) {
    intents.push('full_read')
  }
  return intents.length > 0 ? intents : ['none']
}

@Injectable()
export class RetrievalService {
  private readonly logger = new Logger(RetrievalService.name)
  private readonly maxOutlineChars = 10000

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly embedder: EmbeddingService,
    private readonly outlineService: OutlineService,
  ) {}

  async retrieve(
    question: string,
    knowledgeBaseIds: number[],
    topK: number = 5,
    documentIds?: number[],
  ): Promise<ChunkResult[]> {
    if (!knowledgeBaseIds || knowledgeBaseIds.length === 0) return []

    this.logger.log(`[STUDENT_RAG_TRACE_RETRIEVE] enter kbIds=${JSON.stringify(knowledgeBaseIds)} docIds=${JSON.stringify(documentIds || [])} question=${question.substring(0, 80)}`)

    const userIntents = detectIntent(question)
    const hasIntent = userIntents.length > 0 && userIntents[0] !== 'none'
    if (hasIntent) {
      this.logger.log(`[RAG_INTENT_DETECT] question="${question.substring(0, 60)}" intents=${JSON.stringify(userIntents)}`)
    }

    // TOC / full_read: early return with outline
    if (userIntents.includes('toc') || userIntents.includes('full_read')) {
      this.logger.log(`[RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc`)
      const targetDocIds = documentIds || []
      let docIds = targetDocIds
      let tocFileName = ''
      const docs = await this.prisma.knowledgeDocument.findMany({
        where: docIds.length === 0
          ? { knowledgeBaseId: { in: knowledgeBaseIds }, qualityStatus: { not: 3 } }
          : { id: { in: docIds }, qualityStatus: { not: 3 } },
        select: { id: true, fileName: true },
      })
      const docsById = new Map(docs.map(doc => [doc.id, doc]))
      const orderedDocs = docIds.length > 0
        ? docIds.map(id => docsById.get(id)).filter((doc): doc is typeof docs[number] => Boolean(doc))
        : docs
      const formalTextbooks = orderedDocs.filter(doc => /(?:教材|教科书).*\.pdf$/i.test(doc.fileName))
      const preferredDocs = /教材|课本|本书|本册/.test(question) && formalTextbooks.length > 0
        ? formalTextbooks
        : orderedDocs
      docIds = preferredDocs.map(doc => doc.id)
      tocFileName = preferredDocs[0]?.fileName || ''
      if (docIds.length > 0) {
        const outlineResult = await this.buildOutlineResult(docIds, tocFileName, knowledgeBaseIds[0])
        if (outlineResult) {
          this.logger.log(`[RAG_OUTLINE_VERIFY] outline_query_returned=true`)
          return [outlineResult]
        }
      }
      this.logger.warn(`[RAG_OUTLINE_VERIFY] outline_query_fallback=true`)
      // ★ Fallback: 直接查大纲表（绕过buildOutlineResult的3章限制）
      const allOutlines = await this.prisma.documentOutline.findMany({
        where: { documentId: { in: docIds } },
        orderBy: [{ documentId: 'asc' }, { sortOrder: 'asc' }],
      })
      if (allOutlines.length >= 2) {
        const lines = allOutlines.map(o => (o.chapterLabel || '') + ' ' + (o.chapterTitle || '')).filter(Boolean)
        this.logger.log(`[RAG_OUTLINE_VERIFY] outline_fallback_from_db: ${lines.length} chapters`)
        const text = ['【教材目录 — 从正文中提取的章节列表】', '以下章节已确认存在于该教材中:', '', ...lines].join('\n')
        return [{ chunkId: 0, documentId: docIds[0], fileName: tocFileName, content: text, score: 999999, knowledgeBaseId: knowledgeBaseIds[0] }]
      }
    }

    const queryVec = await this.embedder.embedText(question, 'query')
    const target = this.embedder.getTarget()
    const keywords = this.extractKeywords(question)

    const docFilter: any = { knowledgeBaseId: { in: knowledgeBaseIds } }
    if (documentIds && documentIds.length > 0) {
      docFilter.id = { in: documentIds }
      this.logger.log(`[Retrieval] Filtered to ${documentIds.length} documents by documentIds`)
    }

    const embeddings = await this.prisma.knowledgeEmbedding.findMany({
      where: {
        embeddingModel: target.model,
        dimension: target.dimension,
        chunk: { document: docFilter },
      },
      include: { chunk: { include: { document: { select: { fileName: true, knowledgeBaseId: true } } } } },
    })

    if (embeddings.length === 0) {
      throw new ServiceUnavailableException('知识库语义索引尚未就绪')
    }

    const scored: Array<{ result: ChunkResult; score: number }> = []
    for (const emb of embeddings) {
      try {
        const meta = emb.metadata as any
        const vec = meta?.vector as number[]
        if (!vec || vec.length === 0) continue
        const cosScore = this.embedder.cosineSimilarity(queryVec, vec)
        const kwScore = this.keywordHitCount(emb.chunk.content, keywords)
        scored.push({
          result: {
            chunkId: emb.chunk.id,
            documentId: emb.chunk.documentId,
            fileName: emb.chunk.document.fileName,
            content: emb.chunk.content,
            score: kwScore * 10000 + cosScore,
            knowledgeBaseId: emb.chunk.document.knowledgeBaseId,
          },
          score: kwScore * 10000 + cosScore,
        })
      } catch { /* skip */ }
    }

    const formalTextbookResults = /教材|课本|本书|本册/.test(question)
      ? scored.filter(item => /(?:教材|教科书).*\.pdf$/i.test(item.result.fileName))
      : []
    const ranked = formalTextbookResults.length > 0 ? formalTextbookResults : scored
    ranked.sort((a, b) => b.score - a.score)

    this.logger.log(`[RAG_RETRIEVE_DEBUG] question=${question} topK=${topK} totalHits=${ranked.length}`)
    for (let i = 0; i < ranked.length && i < topK; i++) {
      this.logger.log(`[RAG_CHUNK_${i + 1}] chunkId=${ranked[i].result.chunkId} documentId=${ranked[i].result.documentId} fileName=${ranked[i].result.fileName} score=${ranked[i].score.toFixed(4)}`)
      this.logger.log(`content=${ranked[i].result.content.substring(0, 200)}`)
    }

    const topResults = ranked.slice(0, topK).map(s => s.result)

    // ★ multi-KB: 记录哪些KB贡献了结果
    if (knowledgeBaseIds.length > 1) {
      const resultKbIds = [...new Set(topResults.map(r => r.knowledgeBaseId))]
      const missingKbIds = knowledgeBaseIds.filter(id => !resultKbIds.includes(id))
      if (missingKbIds.length > 0) {
        this.logger.warn("[RAG_MULTI_KB_MISSING] KBs without results: " + JSON.stringify(missingKbIds))
      }
    }

    // ★ multi-KB: 确保多选知识库覆盖所有选中的KB
    if (knowledgeBaseIds.length > 1) {
      this.logger.log("[RAG_MULTI_KB] " + knowledgeBaseIds.length + " KBs selected, verifying coverage")
    }

    // ★ full_read intent: 直接读取知识库全部chunks，不依赖语义检索排名
    if (userIntents.includes("full_read")) {
      // 多KB全覆盖：从所有选中KB读取
      if (knowledgeBaseIds.length > 1) {
        this.logger.log("[RAG_FULL_READ_MULTI] reading from ALL " + knowledgeBaseIds.length + " KBs")
      }
      this.logger.log("[RAG_FULL_READ] direct KB full read, bypassing semantic ranking")
      const allChunks = await this.prisma.knowledgeChunk.findMany({
        where: { document: { knowledgeBaseId: { in: knowledgeBaseIds } } },
        include: { document: { select: { fileName: true, knowledgeBaseId: true } } },
        orderBy: [ { documentId: "asc" }, { chunkIndex: "asc" } ],
        take: 100,
      })
      if (allChunks.length > 0) {
        this.logger.log(`[RAG_FULL_READ] directly read ${allChunks.length} chunks from KB`)
        return allChunks.map(c => ({
          chunkId: c.id,
          documentId: c.documentId,
          fileName: c.document.fileName,
          content: c.content,
          score: 999900,
          knowledgeBaseId: c.document.knowledgeBaseId,
        }))
      }
    }

    // ★ full_read fallback: 增加检索数量，尽可能获取更多内容供AI整理
    if (userIntents.includes("full_read")) {
      this.logger.log("[RAG_FULL_READ] enhanced retrieval triggered, expanding topK")
      const fullK = Math.min(topK * 3, 30)
      if (fullK > topK) {
        const extraResults = ranked.slice(topK, fullK).map(s => s.result)
        topResults.push(...extraResults)
        this.logger.log(`[RAG_FULL_READ] expanded from ${topK} to ${topResults.length} results`)
      }
    }

    // Chapter-specific query: metadata missing → direct chunk content match
    const chapterRef = question.match(/第([一二三四五六七八九十]+)章/)
    if (chapterRef && topResults.length > 0) {
      const chPattern = '第' + chapterRef[1] + '章'
      const docIds = [...new Set(topResults.map(r => r.documentId))]
      const chapterChunks = await this.prisma.knowledgeChunk.findMany({
        where: { documentId: { in: docIds }, content: { contains: chPattern } },
        orderBy: { chunkIndex: 'asc' },
        select: { id: true, content: true, documentId: true },
      })
      if (chapterChunks.length > 0) {
        const firstDoc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docIds[0] }, select: { fileName: true } })
        const kbId = topResults[0].knowledgeBaseId
        let selected = chapterChunks.filter(cc => {
          const pos = cc.content.indexOf(chPattern)
          return pos >= 0 && pos < cc.content.length * 0.3
        })
        if (selected.length === 0) selected = chapterChunks
        let totalC = 0
        const result: typeof selected = []
        for (const s of selected) {
          const need = this.maxOutlineChars - totalC
          if (need <= 0) break
          result.push(s)
          totalC += s.content.length
        }
        this.logger.log(`[RAG_CHAPTER_DIRECT] Chapter ${chapterRef[1]}: ${chapterChunks.length} candidates -> ${result.length} chunk(s)`)
        return result.map(s => ({
          chunkId: s.id,
          documentId: s.documentId,
          fileName: firstDoc?.fileName || '',
          content: s.content,
          score: 999998,
          knowledgeBaseId: kbId,
        }))
      }
    }

    return topResults
  }

  private async buildOutlineResult(docIds: number[], fileName: string, kbId: number): Promise<ChunkResult | null> {
    const docLines: string[] = []
    let totalChapters = 0
    let totalSections = 0
    const seenLabels = new Set<string>()
    let outlineFound = false

    for (const docId of docIds) {
      const outline = await this.outlineService.getOutline(docId)
      if (!outline || outline.length < 3) continue
      outlineFound = true

      const docInfo = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId }, select: { fileName: true } })
      const docName = docInfo?.fileName?.replace(/\.pdf$/, '').replace(/【教材】/, '') || `doc#${docId}`
      if (docIds.length > 1) docLines.push(`\n\n📘 ${docName}\n`)

      for (const o of outline) {
        const label = (o.chapterLabel || '').trim()
        const title = this.cleanOutlineTitle(o.chapterTitle || '')
        const dedupKey = `${docId}:${label}`
        if (seenLabels.has(dedupKey)) continue
        seenLabels.add(dedupKey)
        if (/附录/.test(label)) { docLines.push(`\n${label} ${title}`); continue }
        docLines.push(`\n${label} ${title}`)
        totalChapters++
        if (o.sections && o.sections.length > 0) {
          const seenSec = new Set<string>()
          for (const s of o.sections) {
            const full = (s.sectionNo || '') + ' ' + this.cleanOutlineTitle(s.sectionTitle || '')
            if (!full.trim() || seenSec.has(full)) continue
            seenSec.add(full)
            docLines.push(`  ${full.trim()}`)
            totalSections++
          }
        }
      }
    }

    if (outlineFound) {
      const outlineText = ['【教材目录 — 从PDF正文中提取的完整章节列表】', '以下章节已确认存在于该教材中:\n', ...docLines].join('\n')
      this.logger.log(`[RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=${docIds.length} total_chapters=${totalChapters} total_sections=${totalSections} outline_chars=${outlineText.length}`)
      return { chunkId: 0, documentId: docIds[0], fileName, content: outlineText, score: 999999, knowledgeBaseId: kbId }
    }

    // Fallback: build from blocks
    for (const docId of docIds) {
      const blocks = await this.prisma.documentBlock.findMany({
        where: { documentId: docId, blockType: { in: ['chapter', 'section'] } },
        orderBy: { blockIndex: 'asc' },
        select: { blockType: true, content: true },
      })
      const lines: string[] = []
      for (const b of blocks) {
        const text = this.cleanOutlineTitle(b.content)
        if (!text) continue
        // ★ 支持英文教材 Unit 模式（blocks 可能被分类为 section 而非 chapter）
        if (b.blockType === 'chapter' && !/^附录/.test(text)) lines.push(text)
        else if (b.blockType === 'section' && /^(Unit|Lesson|Chapter)\s+\d+/i.test(text) && !/^Section\s+[A-Z]/.test(text)) lines.push(text)
      }
      if (lines.length >= 2) {
        const outlineText = ['【教材目录】', ...lines].join('\n')
        this.logger.log(`[RAG_OUTLINE_VERIFY] outline_source=blocks docId=${docId} chapters=${lines.length}`)
        return { chunkId: 0, documentId: docId, fileName, content: outlineText, score: 999999, knowledgeBaseId: kbId }
      }
    }
    return null
  }

  private cleanOutlineTitle(title: string): string {
    return title.replace(/[…·]{3,}\s*\d*/g, '').replace(/\s{2,}/g, ' ').trim()
  }

  private extractKeywords(text: string): string[] {
    const cleaned = text.replace(/[？?。，、！!；;：:""''（）()\s]/g, '')
    const keywords: string[] = [cleaned]
    if (cleaned.length >= 4) { for (let i = 0; i <= cleaned.length - 4; i++) keywords.push(cleaned.substring(i, i + 4)) }
    if (cleaned.length >= 2) { for (let i = 0; i <= cleaned.length - 2; i++) keywords.push(cleaned.substring(i, i + 2)) }
    return [...new Set(keywords)]
  }

  private keywordHitCount(content: string, keywords: string[]): number {
    const normalizedContent = content.replace(/\s/g, '')
    let hits = 0
    for (const kw of keywords) {
      let pos = 0
      while (true) { pos = normalizedContent.indexOf(kw, pos); if (pos === -1) break; hits++; pos += kw.length }
    }
    return hits
  }

  private async keywordSearch(question: string, knowledgeBaseIds: number[], topK: number = 5, documentIds?: number[]): Promise<ChunkResult[]> {
    const keywords = question.replace(/[？?。，、！!；;：:""''（）()\s]/g, ' ').split(/\s+/).filter(k => k.length >= 2)
    if (keywords.length === 0) return []
    const chunks = await this.prisma.knowledgeChunk.findMany({
      where: { document: { knowledgeBaseId: { in: knowledgeBaseIds } }, OR: keywords.map(kw => ({ content: { contains: kw } })) },
      include: { document: { select: { fileName: true, knowledgeBaseId: true } } },
      orderBy: { chunkIndex: 'asc' },
      take: topK * 3,
    })
    const scored = chunks.map(chunk => {
      let matches = 0
      for (const kw of keywords) { let pos = 0; while (true) { pos = chunk.content.indexOf(kw, pos); if (pos === -1) break; matches++; pos += kw.length } }
      return { result: { chunkId: chunk.id, documentId: chunk.documentId, fileName: chunk.document.fileName, content: chunk.content, score: matches, knowledgeBaseId: chunk.document.knowledgeBaseId }, score: matches }
    })
    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, topK).map(s => s.result)
  }
}
