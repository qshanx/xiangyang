import { Injectable, Inject, Logger, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateSessionV2Dto, UpdateSessionV2Dto, SendMessageV2Dto, SelectKnowledgeBaseV2Dto, QueryKnowledgeBaseV2Dto } from './dto/student-v2.dto'
import { getStudentAccessibleKbIds } from '../student/student-kb-access'
import { RetrievalService } from '../rag/retrieval.service'
import { LlmService } from '../rag/llm.service'
import { SourceCitation, SourceCitationService } from '../rag/source-citation.service'
import { EmbeddingService } from '../rag/embedding.service'

@Injectable()
export class StudentV2Service {
  private readonly logger = new Logger(StudentV2Service.name)

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly retrieval: RetrievalService,
    private readonly llm: LlmService,
    private readonly sourceCitations: SourceCitationService,
    private readonly embedder: EmbeddingService,
  ) {}

  // ══════════════════════════════════════════════════
  //  第一部分：会话管理
  // ══════════════════════════════════════════════════

  async getSessions(userId: number) {
    return this.prisma.chatSessionV2.findMany({
      where: { userId, status: 1 },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, subject: true, knowledgeBaseId: true, totalMessages: true, status: true, createdAt: true, updatedAt: true },
    })
  }

  async createSession(userId: number, dto: CreateSessionV2Dto) {
    if (!dto.subject || dto.subject.trim().length === 0) {
      throw new BadRequestException('创建新版对话必须指定学科')
    }
    const now = new Date()
    const title = dto.title || `${dto.subject} · 对话`
    const session = await this.prisma.chatSessionV2.create({
      data: { userId, title, subject: dto.subject, totalMessages: 0, status: 1, createdAt: now, updatedAt: now },
      select: { id: true, title: true, subject: true, knowledgeBaseId: true, totalMessages: true, status: true, createdAt: true, updatedAt: true },
    })
    this.logger.log(`[V2] 用户 ${userId} 创建新版会话: ${session.id} - ${title}`)
    return session
  }

  async updateSession(id: number, userId: number, dto: UpdateSessionV2Dto) {
    const session = await this.prisma.chatSessionV2.findUnique({ where: { id } })
    if (!session) throw new NotFoundException('新版对话不存在')
    if (session.userId !== userId) throw new ForbiddenException('无权操作该对话')
    const data: any = {}
    if (dto.title !== undefined) data.title = dto.title
    return this.prisma.chatSessionV2.update({
      where: { id }, data,
      select: { id: true, title: true, subject: true, knowledgeBaseId: true, totalMessages: true, status: true, createdAt: true, updatedAt: true },
    })
  }

  async deleteSession(id: number, userId: number) {
    const session = await this.prisma.chatSessionV2.findUnique({ where: { id } })
    if (!session) throw new NotFoundException('新版对话不存在')
    if (session.userId !== userId) throw new ForbiddenException('无权操作该对话')
    await this.prisma.chatSessionV2.delete({ where: { id } })
    return { deleted: true }
  }

  async clearAllSessions(userId: number) {
    const result = await this.prisma.chatSessionV2.deleteMany({ where: { userId } })
    return { deleted: result.count }
  }

  // ══════════════════════════════════════════════════
  //  第二部分：知识库管理
  // ══════════════════════════════════════════════════

  /**
   * 获取当前学生在该学科下可用的知识库清单
   * 权限过滤 + 状态过滤 + 资料完整性检查
   */
  async getAvailableKnowledgeBases(userId: number, subject: string) {
    if (!subject) throw new BadRequestException('必须指定学科')

    const subjectRecord = await this.prisma.subject.findFirst({
      where: { name: subject, isActive: 1 },
    })
    if (!subjectRecord) return []

    // 获取学生可用的知识库ID集合
    const accessibleIds = await getStudentAccessibleKbIds(this.prisma, userId)

    // ★ 权限默认拒绝：无任何授权路径的学生看不到任何知识库
    if (accessibleIds.size === 0) return []

    // 查询条件：学科匹配 + 启用 + 解析完成 + 有可用文档 + 权限过滤
    const kbs = await this.prisma.knowledgeBase.findMany({
      where: {
        subjectId: subjectRecord.id,
        isActive: 1,
        parseStatus: 2,
        embeddingStatus: 2,
        totalChunks: { gt: 0 },
        id: { in: Array.from(accessibleIds) },
      },
      select: {
        id: true, name: true, description: true,
        gradeId: true, textbookId: true, version: true,
        totalChunks: true, parseStatus: true, embeddingStatus: true,
        grade: { select: { name: true } },
        textbook: { select: { name: true } },
        _count: { select: { documents: { where: { qualityStatus: { not: 3 } } } } },
      },
      orderBy: { sortOrder: 'asc' },
    })

    return kbs
      .filter(kb => kb._count.documents > 0) // 必须有可用文档
      .map(kb => ({
        id: kb.id,
        name: kb.name,
        description: kb.description,
        grade: kb.grade?.name || null,
        textbook: kb.textbook?.name || null,
        version: kb.version || null,
        totalChunks: kb.totalChunks,
        parseStatus: kb.parseStatus,
        embeddingStatus: kb.embeddingStatus,
        availableDocs: kb._count.documents,
        available: true,
      }))
  }

  /**
   * 为会话选择知识库（严格校验可用性）
   */
  async selectKnowledgeBase(sessionId: number, userId: number, dto: SelectKnowledgeBaseV2Dto) {
    const session = await this.prisma.chatSessionV2.findUnique({ where: { id: sessionId } })
    if (!session) throw new NotFoundException('新版对话不存在')
    if (session.userId !== userId) throw new ForbiddenException('无权操作该对话')

    if (dto.knowledgeBaseId === null || dto.knowledgeBaseId === undefined) {
      await this.prisma.chatSessionV2.update({
        where: { id: sessionId },
        data: { knowledgeBaseId: null, updatedAt: new Date() },
      })
      return { knowledgeBaseId: null, message: '已取消知识库选择' }
    }

    // 严格校验知识库可用性
    const kb = await this.prisma.knowledgeBase.findUnique({
      where: { id: dto.knowledgeBaseId },
      include: { subject: true, _count: { select: { documents: { where: { qualityStatus: { not: 3 } } } } } },
    })
    if (!kb) throw new NotFoundException('知识库不存在')
    if (kb.subject?.name !== session.subject) {
      throw new BadRequestException(`该知识库不属于「${session.subject}」学科，无法选择`)
    }
    if (!kb.isActive) throw new BadRequestException('该知识库已停用，无法选择')
    if (kb.parseStatus !== 2) throw new BadRequestException('该知识库尚未完成资料解析，暂不可用')
    if (kb.totalChunks === 0) throw new BadRequestException('该知识库没有可查询的资料内容')
    if (kb._count.documents === 0) throw new BadRequestException('该知识库没有可用的文档')

    // ★ 权限校验：确认当前学生有权使用该知识库
    const accIds = await getStudentAccessibleKbIds(this.prisma, userId)
    if (!accIds.has(kb.id)) {
      throw new ForbiddenException('您无权选择该知识库')
    }

    await this.prisma.chatSessionV2.update({
      where: { id: sessionId },
      data: { knowledgeBaseId: dto.knowledgeBaseId, updatedAt: new Date() },
    })
    this.logger.log(`[V2] 用户 ${userId} 会话 ${sessionId} 选择知识库: ${kb.name}(${kb.id})`)

    return {
      knowledgeBaseId: kb.id,
      knowledgeBaseName: kb.name,
      message: `已选择知识库：${kb.name}`,
    }
  }

  // ══════════════════════════════════════════════════
  //  第三部分：知识库查询
  // ══════════════════════════════════════════════════

  /**
   * 智能关键词提取：保留章节名称和完整短语，不过度拆分
   */
  private extractSmartKeywords(content: string): { exactPhrases: string[]; titleWords: string[]; keywords: string[] } {
    const exactPhrases: string[] = []
    const titleWords: string[] = []
    const keywords: string[] = []

    // 提取完整章节名模式
    const fullChapterPattern = /第[一二三四五六七八九十百零]+[章节课单元篇部]\s*\S+/g
    const fullMatches = content.matchAll(fullChapterPattern)
    for (const m of fullMatches) {
      exactPhrases.push(m[0].trim())
    }

    // 单独提取章节编号
    const chapterPattern = /第[一二三四五六七八九十百零]+[章节课单元篇部]/g
    const chapterMatches = content.matchAll(chapterPattern)
    for (const m of chapterMatches) {
      if (!exactPhrases.includes(m[0])) exactPhrases.push(m[0])
      // 取章节名后面的内容
      const after = content.substring(m.index! + m[0].length).trim().split(/[，。！？、；：\s]/)[0]
      if (after && after.length >= 2 && !exactPhrases.includes(after)) {
        exactPhrases.push(after)
      }
    }

    // 书名号中的内容
    const bookPattern = /《[^》]+》/g
    for (const m of content.matchAll(bookPattern)) {
      exactPhrases.push(m[0])
    }

    // 清洗并分词
    const cleaned = content.replace(/[，。！？、；：""''（）【】《》「」\s]+/g, ' ')
    const rawTerms = cleaned.split(/\s+/).filter(k => k.length > 0)

    // 停用词表
    const stopWords = new Set(['的', '了', '是', '在', '有', '什么', '怎么', '如何', '哪些', '这个', '那个', '内容', '请问', '我', '你', '他', '它', '们', '和', '与', '或', '就', '也', '还', '但', '而', '且', '因为', '所以', '如果', '虽然', '然后', '可以', '能', '会', '要', '没', '不', '吗', '啊', '呢', '吧', '呀', '请', '问', '是', '的', '有', '了', '在', '和', '与'])

    for (const t of rawTerms) {
      if (exactPhrases.includes(t) || stopWords.has(t)) continue
      if (t.length >= 4) titleWords.push(t)
      else if (t.length >= 2) keywords.push(t)
    }

    return {
      exactPhrases: [...new Set(exactPhrases)],
      titleWords: [...new Set(titleWords)],
      keywords: [...new Set(keywords)],
    }
  }

  async queryKnowledgeBase(sessionId: number, userId: number, dto: QueryKnowledgeBaseV2Dto) {
    const session = await this.prisma.chatSessionV2.findUnique({ where: { id: sessionId } })
    if (!session) throw new NotFoundException('新版对话不存在')
    if (session.userId !== userId) throw new ForbiddenException('无权操作该对话')

    if (!session.knowledgeBaseId) {
      return { queryPerformed: false, message: '请先选择知识库。当前没有可查询的课程资料。', results: [] }
    }

    const kb = await this.prisma.knowledgeBase.findUnique({
      where: { id: session.knowledgeBaseId },
      select: { id: true, name: true, isActive: true, totalChunks: true },
    })
    if (!kb || !kb.isActive) {
      return { queryPerformed: true, message: '当前选择的知识库已不可用，请重新选择。', results: [] }
    }

    // 查询时重新校验学生权限
    const accIds = await getStudentAccessibleKbIds(this.prisma, userId)
    if (!accIds.has(kb.id)) {
      this.logger.warn(`[V2] 用户 ${userId} 尝试查询无权限知识库 ${kb.id}`)
      return { queryPerformed: true, message: '您当前没有权限使用该知识库进行查询。', results: [] }
    }

    // ★★★ 全新多策略查询 ★★★
    const { exactPhrases, titleWords, keywords } = this.extractSmartKeywords(dto.content)

    // 按评分聚合结果
    const scoredChunks: Map<number, { chunk: any; score: number; matchType: string }> = new Map()

    const addOrUpdate = (chunk: any, addScore: number, matchType: string) => {
      const existing = scoredChunks.get(chunk.id)
      if (existing) {
        existing.score += addScore
        // 保留更好的匹配类型
        const typeRank = ['exact_phrase', 'chapter_match', 'file_match', 'title_match', 'keyword_match', 'simple_match']
        if (typeRank.indexOf(matchType) < typeRank.indexOf(existing.matchType)) {
          existing.matchType = matchType
        }
      } else {
        scoredChunks.set(chunk.id, { chunk, score: addScore, matchType })
      }
    }

    // 获取所有可用文档
    const allDocs = await this.prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId: session.knowledgeBaseId, qualityStatus: { not: 3 } },
      select: { id: true, fileName: true },
    })
    const docIds = allDocs.map(d => d.id)
    if (docIds.length === 0) {
      return { queryPerformed: true, knowledgeBaseName: kb.name, message: '知识库中暂无可查询的资料内容。', results: [], totalAvailable: 0 }
    }

    // ★★★ 知识库结构/目录查询检测 ★★★
    // 识别"所有章节""章节目录""知识库目录""本书有哪些单元"等自然语言
    const kbStructurePattern = /(所有章节|章节目录|教材目录|所有目录|知识库.*目录|引用.*知识库.*目录|输出.*目录|全部章节|本书.*哪些|引用.*知识库.*章节|所有单元|目录.*全部|本册|本册教材|多少章节|全书.*结构|全书.*目录|有多少.*章|有多少.*单元|有什么.*章|有什么.*单元|列出.*章|列出.*单元)/i
    const isKbStructureQuery = kbStructurePattern.test(dto.content) && dto.content.length < 30
    if (isKbStructureQuery) {
      const outlines = await this.prisma.documentOutline.findMany({
        where: { documentId: { in: docIds } },
        include: { sections: { orderBy: { sortOrder: 'asc' } } },
        orderBy: { chapterNo: 'asc' },
      })
            // 无结构化大纲时返回有用提示
      if (outlines.length === 0) {
        const msg = "当前知识库共 " + (kb.totalChunks || 0) + " 条资料，但未提取到章节结构信息。该资料可能不以标准章节/单元方式组织，或内容尚未完成结构化解析。";
        return {
          queryPerformed: true, knowledgeBaseName: kb.name,
          message: msg,
          totalFound: 1,
          results: [{ fileName: "知识库信息", matchCount: 1, topScore: 1000, chunks: [{ chunkIndex: -1, content: msg, matchType: "kb_info", score: 1000 }] }],
          totalAvailable: kb.totalChunks || null, chapterQuery: false,
        }
      }
      if (outlines.length > 0) {
        let resultText = `【教材目录 — 从PDF正文中提取的完整章节列表】\n以下章节已确认存在于当前知识库中：\n\n`
        for (const o of outlines) {
          resultText += `${o.chapterLabel}${o.chapterTitle ? ' ' + o.chapterTitle : ''}\n`
          for (const s of o.sections) {
            resultText += `  ${s.sectionNo}. ${s.sectionTitle}\n`
          }
          resultText += '\n'
        }
        return {
          queryPerformed: true, knowledgeBaseName: kb.name,
          message: `${outlines.length} 个章节 · ${outlines.reduce((s, o) => s + o.sections.length, 0)} 个小节`,
          totalFound: Math.max(1, outlines.length),
          results: [{ fileName: '章节目录', matchCount: Math.max(1, outlines.length), topScore: 2000, chunks: [{ chunkIndex: -1, content: resultText, matchType: 'chapter_directory', score: 2000 }] }],
          totalAvailable: kb.totalChunks || null, chapterQuery: false,
        }
      }
    }

    // ★★★ 章节查询检测与路由 ★★★
    const chapterInfo = this.isChapterQuery(dto.content)
    if (chapterInfo.isChapter) {
      const chResult = await this.queryChapterContent(sessionId, userId, dto, chapterInfo, kb, docIds)
      if (chResult) return chResult
    }

    // 策略1: 精确短语匹配 — 完整章节名称/知识点名
    if (exactPhrases.length > 0) {
      const phraseChunks = await this.prisma.knowledgeChunk.findMany({
        where: {
          documentId: { in: docIds },
          OR: exactPhrases.map(term => ({ content: { contains: term } })),
        },
        select: { id: true, chunkIndex: true, content: true, document: { select: { id: true, fileName: true } } },
      })
      for (const c of phraseChunks) {
        let phraseScore = 1000
        // 如果有多个精确短语匹配，加分
        for (const phrase of exactPhrases) {
          if (c.content.includes(phrase)) phraseScore += 200
        }
        addOrUpdate(c, phraseScore, 'exact_phrase')
      }
    }

    // 策略2: 文件名匹配
    const fileNameTerms = [...exactPhrases, ...titleWords].slice(0, 5)
    if (fileNameTerms.length > 0) {
      const fileChunks = await this.prisma.knowledgeChunk.findMany({
        where: {
          documentId: { in: docIds },
          OR: fileNameTerms.map(term => ({ document: { fileName: { contains: term } } })),
        },
        select: { id: true, chunkIndex: true, content: true, document: { select: { id: true, fileName: true } } },
      })
      for (const c of fileChunks) addOrUpdate(c, 400, 'file_match')
    }

    // 策略3: 多关键词匹配（长词优先）
    if (titleWords.length > 0) {
      const titleChunks = await this.prisma.knowledgeChunk.findMany({
        where: {
          documentId: { in: docIds },
          OR: titleWords.map(term => ({ content: { contains: term } })),
        },
        select: { id: true, chunkIndex: true, content: true, document: { select: { id: true, fileName: true } } },
      })
      for (const c of titleChunks) {
        let matchCount = 0
        for (const term of titleWords) {
          if (c.content.includes(term)) matchCount++
        }
        addOrUpdate(c, 150 + matchCount * 50, 'title_match')
      }
    }

    // 策略4: 普通关键词回退
    if (scoredChunks.size === 0 && keywords.length > 0) {
      const kwChunks = await this.prisma.knowledgeChunk.findMany({
        where: {
          documentId: { in: docIds },
          OR: keywords.map(term => ({ content: { contains: term } })),
        },
        select: { id: true, chunkIndex: true, content: true, document: { select: { id: true, fileName: true } } },
      })
      for (const c of kwChunks) {
        let matchCount = 0
        for (const term of keywords) {
          if (c.content.includes(term)) matchCount++
        }
        addOrUpdate(c, 20 + matchCount * 15, 'keyword_match')
      }
    }

    // 策略5: 简单宽松匹配（仅当完全没结果时）
    if (scoredChunks.size === 0) {
      const simpleTerms = dto.content.replace(/[，。！？、；：""''（）【】《》「」\s]/g, ' ').split(/\s+/).filter(k => k.length >= 3)
      if (simpleTerms.length > 0) {
        const simpleChunks = await this.prisma.knowledgeChunk.findMany({
          where: {
            documentId: { in: docIds },
            OR: simpleTerms.slice(0, 8).map(term => ({ content: { contains: term } })),
          },
          select: { id: true, chunkIndex: true, content: true, document: { select: { id: true, fileName: true } } },
        })
        for (const c of simpleChunks) addOrUpdate(c, 10, 'simple_match')
      }
    }

    // ★★★ 章节边界检测与污染惩罚 ★★★
    // 检查用户问题是否特指某一章
    const targetChapterPattern = /第([一二三四五六七八九十百零]+)([章节课])/g
    const targetChapters: string[] = []
    let chapterMatch: RegExpExecArray | null
    while ((chapterMatch = targetChapterPattern.exec(dto.content)) !== null) {
      targetChapters.push(chapterMatch[0])
    }

    if (targetChapters.length > 0 && scoredChunks.size > 0) {
      const allChapterPattern = /第[一二三四五六七八九十百零]+章/g
      for (const [chunkId, item] of scoredChunks) {
        const content = item.chunk.content as string
        const foundChapters: string[] = []
        let cm: RegExpExecArray | null
        const re = new RegExp(allChapterPattern)
        while ((cm = re.exec(content)) !== null) {
          if (!foundChapters.includes(cm[0])) foundChapters.push(cm[0])
        }
        // 污染惩罚：每出现一个非目标章节扣300分
        const otherChapters = foundChapters.filter(fc => !targetChapters.includes(fc))
        if (otherChapters.length > 0) {
          item.score = Math.max(0, item.score - otherChapters.length * 300)
        }
        // 包含目标章节头则确认归属加分
        if (foundChapters.some(fc => targetChapters.includes(fc))) {
          item.score += 500
        }
      }
    }

    // ★★★ 按分数降序排序，取前20条 ★★★
    const sorted = Array.from(scoredChunks.values()).sort((a, b) => b.score - a.score).slice(0, 20)

    if (sorted.length === 0) {
      const totalChunksInKb = kb.totalChunks || 0
      let reason = '当前选择的知识库中没有找到相关资料。'
      if (totalChunksInKb === 0) reason = '知识库中暂无可查询的资料内容。'
      else reason = `已在知识库中查询，未匹配到相关内容。共 ${totalChunksInKb} 条资料。`
      return { queryPerformed: true, knowledgeBaseName: kb.name, message: reason, totalFound: 0, results: [], totalAvailable: totalChunksInKb }
    }

    // 按文档分组
    const docsMap = new Map<string, any[]>()
    for (const item of sorted) {
      const c = item.chunk
      const key = c.document.fileName || '未知文件'
      if (!docsMap.has(key)) docsMap.set(key, [])
      docsMap.get(key)!.push({
        chunkIndex: c.chunkIndex,
        content: c.content.substring(0, 1500),
        matchType: item.matchType,
        score: item.score,
      })
    }

    const results = Array.from(docsMap.entries()).map(([fileName, items]) => ({
      fileName,
      matchCount: items.length,
      topScore: Math.max(...items.map(i => i.score)),
      chunks: items,
    }))
    results.sort((a, b) => b.topScore - a.topScore)

    // 完整性标记
    const isListingQuestion = /(有哪些|有什么|列举|列出|全部|所有|目录|章节).*(章|节|单元|课文|篇|知识点|考点|公式|定理)/.test(dto.content)
    let completeness: 'partial' | 'complete' | 'unknown' = 'unknown'
    if (isListingQuestion) {
      const total = kb.totalChunks || 0
      completeness = total > 0 && sorted.length >= total * 0.7 ? 'complete' : 'partial'
    }

    this.logger.log(`[V2] 查询「${kb.name}」找到 ${sorted.length} 条，最高分=${sorted[0]?.score}，类型=${sorted[0]?.matchType}`)

    return {
      queryPerformed: true,
      knowledgeBaseName: kb.name,
      message: `在「${kb.name}」中找到 ${sorted.length} 条相关资料`,
      totalFound: sorted.length,
      totalAvailable: kb.totalChunks || null,
      completeness,
      topScore: sorted[0]?.score || 0,
      topMatchType: sorted[0]?.matchType || '',
      results,
    }
  }

  // ══════════════════════════════════════════════════
  //  第四部分：章节结构定位
  // ══════════════════════════════════════════════════

  /**
   * 构建教材章节→chunk范围映射
   * 扫描文档全部chunk，识别章节头，返回每个章节的chunk索引范围
   */
  private async buildChapterRangeMap(docIds: number[]): Promise<Map<string, { startChunk: number; endChunk: number; sections: string[] }>> {
    const allChunks = await this.prisma.knowledgeChunk.findMany({
      where: { documentId: { in: docIds } },
      orderBy: [{ documentId: 'asc' }, { chunkIndex: 'asc' }],
      select: { id: true, chunkIndex: true, content: true, documentId: true },
    })
    // ★ 优先从 DocumentOutline 读取结构化数据
    const outlines = await this.prisma.documentOutline.findMany({
      where: { documentId: { in: docIds } },
      include: { sections: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    })
    if (outlines.length > 0 && outlines.some(o => o.chunkStartIndex !== null)) {
      const chMap = new Map<string, { startChunk: number; endChunk: number; sections: string[] }>()
      for (const o of outlines) {
        if (o.chunkStartIndex === null) continue
        chMap.set(o.chapterLabel, {
          startChunk: o.chunkStartIndex,
          endChunk: (o.chunkEndIndex || o.chunkStartIndex + 1),
          sections: o.sections.map(s => s.sectionNo + ' ' + s.sectionTitle),
        })
      }
      return chMap
    }
    if (allChunks.length === 0) return new Map()

    const chapterPattern = /第[一二三四五六七八九十百零]+章/g
    const chapterFirstIdx = new Map<string, number>()
    const orderedChapters: string[] = []

    for (const chunk of allChunks) {
      const matches = [...chunk.content.matchAll(chapterPattern)]
      for (const m of matches) {
        const chName = m[0]
        if (!chapterFirstIdx.has(chName)) {
          chapterFirstIdx.set(chName, chunk.chunkIndex)
          orderedChapters.push(chName)
        }
      }
    }

    // Sort chapters by numeric order
    const cnToNum: Record<string, number> = { '一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,'十一':11,'十二':12 }
    orderedChapters.sort((a, b) => {
      const numA = cnToNum[a.replace(/[^一-龥]/g, '')] || 0
      const numB = cnToNum[b.replace(/[^一-龥]/g, '')] || 0
      return numA - numB
    })

    // Find true start for each chapter (handle TOC out-of-order mentions)
    const trueStart = new Map<string, number>()
    for (let i = 0; i < orderedChapters.length; i++) {
      const ch = orderedChapters[i]
      const rawStart = chapterFirstIdx.get(ch)!
      let actualStart = rawStart
      if (i > 0) {
        const prevCh = orderedChapters[i - 1]
        const prevStart = trueStart.get(prevCh)!
        const prevChunks = allChunks.filter(c => c.chunkIndex >= prevStart && c.content.includes(prevCh))
        const lastPrevChunk = prevChunks.length > 0 ? prevChunks[prevChunks.length - 1].chunkIndex : prevStart
        actualStart = Math.max(rawStart, lastPrevChunk + 1)
      }
      trueStart.set(ch, actualStart)
    }

    const lastChunkIdx = allChunks[allChunks.length - 1].chunkIndex
    const chapterMap = new Map<string, { startChunk: number; endChunk: number; sections: string[] }>()
    for (let i = 0; i < orderedChapters.length; i++) {
      const ch = orderedChapters[i]
      const end = i + 1 < orderedChapters.length ? trueStart.get(orderedChapters[i + 1])! : lastChunkIdx + 1
      chapterMap.set(ch, { startChunk: trueStart.get(ch)!, endChunk: end, sections: [] })
    }

    const sectionPattern = /^\s*\d+\s+\S.*$/gm
    for (const [chName, range] of chapterMap) {
      const chText = allChunks.filter(c => c.chunkIndex >= range.startChunk && c.chunkIndex < range.endChunk).map(c => c.content).join('\n')
      const sections = [...new Set([...chText.matchAll(sectionPattern)].map(m => m[0].trim()))].filter(s => /[一-龥]/.test(s) && s.length >= 3).slice(0, 30)
      range.sections = sections
    }

    return chapterMap
  }

  /**
   * 检测用户问题是否为章节查询
   */
  private isChapterQuery(content: string): { isChapter: boolean; chapterName: string; chapterNum: string; isDirectory: boolean } {
    const chPattern = /第([一二三四五六七八九十百零零]+)([章节]|单元)/g
    const match = chPattern.exec(content)
    if (!match) return { isChapter: false, chapterName: '', chapterNum: '', isDirectory: false }

    const chapterNum = match[1]
    const chapterName = match[2] === "单元" ? `第${chapterNum}单元` : `第${chapterNum}章`
    const isDirectory = /(目录|小节|结构|有哪些.*节|节.*名称|什么.*节|列出.*节)/.test(content)

    return { isChapter: true, chapterName, chapterNum, isDirectory }
  }

  /**
   * 章节范围查询：返回目标章节boundary内的完整内容
   */
  private async queryChapterContent(
    sessionId: number, userId: number, dto: QueryKnowledgeBaseV2Dto,
    chapterInfo: { isChapter: boolean; chapterName: string; chapterNum: string; isDirectory: boolean },
    kb: any, docIds: number[],
  ): Promise<any> {
    const chapterMap = await this.buildChapterRangeMap(docIds)
    const range = chapterMap.get(chapterInfo.chapterName)

    if (!range) {
      // Check if the chapter number exceeds the max chapter in this book
      const allChapterNames = Array.from(chapterMap.keys())
      // Convert Chinese numerals to check if "exists"
      const cnMap: Record<string, string> = { '一':'1','二':'2','三':'3','四':'4','五':'5','六':'6','七':'7','八':'8','九':'9','十':'10' }
      const targetNum = parseInt(chapterInfo.chapterNum.split('').map(c => cnMap[c] || c).join('')) || 0
      const maxNum = Math.max(...allChapterNames.map(ch => {
        const numStr = ch.replace(/[^一二三四五六七八九十百零]/g, '')
        return parseInt(numStr.split('').map(c => cnMap[c] || c).join('')) || 0
      }))

      if (targetNum > maxNum) {
        return {
          queryPerformed: true, knowledgeBaseName: kb.name,
          message: `当前教材没有${chapterInfo.chapterName}。`,
          totalFound: 0, results: [], totalAvailable: kb.totalChunks || null,
          chapterQuery: true,
        }
      }

      // Chapter exists in numbering but not detected — fallback to regular query
      return null
    }

    // Load chunks within chapter range
    const allChunks = await this.prisma.knowledgeChunk.findMany({
      where: { documentId: { in: docIds }, chunkIndex: { gte: range.startChunk, lt: range.endChunk } },
      orderBy: { chunkIndex: 'asc' },
      select: { id: true, chunkIndex: true, content: true, document: { select: { id: true, fileName: true } } },
    })

    // Directory query: return only section listing
    if (chapterInfo.isDirectory) {
      if (range.sections.length === 0) {
        const outlineRec = await this.prisma.documentOutline.findFirst({
          where: { chapterLabel: chapterInfo.chapterName, documentId: { in: docIds } },
          include: { sections: { orderBy: { sortOrder: 'asc' } } },
        })
        if (outlineRec && outlineRec.sections.length > 0) {
          range.sections = outlineRec.sections.map(s => s.sectionNo + ' ' + s.sectionTitle)
        }
      }
      if (range.sections.length === 0 && allChunks.length > 0) {
        const secText = allChunks.map(cx => cx.content).join("\n")
        const secPat = /^\s*\d+\s+\S.*$/gm
        range.sections = [...new Set([...secText.matchAll(secPat)].map(mx => mx[0].trim()))]
          .filter(sx => /[一-龥]/.test(sx) && sx.length >= 3 && sx.length <= 40).slice(0, 20)
      }
      if (range.sections.length > 0) {
        const dirText = chapterInfo.chapterName + " 目录\n\n" + range.sections.join("\n")
        return {
          queryPerformed: true, knowledgeBaseName: kb.name,
          message: chapterInfo.chapterName + ' 目录',
          totalFound: range.sections.length, results: [{
            fileName: '章节目录', matchCount: range.sections.length, topScore: 2000, chunks: [{
              chunkIndex: -1, content: dirText, matchType: 'chapter_directory', score: 2000,
            }],
          }], totalAvailable: kb.totalChunks || null, chapterQuery: true, chapterName: chapterInfo.chapterName,
        }
      }
    }
    // Content query: return chapter chunks trimmed of other-chapter content
    const results: Array<{ fileName: string; matchCount: number; topScore: number; chunks: Array<{ chunkIndex: number; content: string; matchType: string; score: number }> }> = []
    for (const dId of [...new Set(allChunks.map(c => c.document.id))]) {
      const docChunks = allChunks.filter(c => c.document.id === dId)
      const docName = docChunks[0]?.document.fileName || '未知文件'

      // Clean chunks: remove parts that belong to other chapters
      const cleanedChunks = docChunks.map(c => {
        let content = c.content
        // If this chunk contains the previous chapter's header, trim it
        const otherChapterPattern = /第[一二三四五六七八九十百零]+章[^\n]*\n?/g
        const allChs = [...content.matchAll(/第[一二三四五六七八九十百零]+章/g)].map(m => m[0])
        const otherChs = allChs.filter(ch => ch !== chapterInfo.chapterName)
        for (const och of otherChs) {
          const idx = content.indexOf(och)
          if (idx >= 0) {
            // If the other chapter appears BEFORE our target chapter, trim preceding content
            const targetIdx = content.indexOf(chapterInfo.chapterName)
            if (targetIdx >= 0 && targetIdx < idx) {
              // Target is before other — trim from other onward
              content = content.substring(0, idx)
            }
          }
        }
        return { chunkIndex: c.chunkIndex, content: content.substring(0, 1500), matchType: 'chapter_content', score: 1500 }
      })

      results.push({ fileName: docName, matchCount: cleanedChunks.length, topScore: 1500, chunks: cleanedChunks })
    }

    return {
      queryPerformed: true, knowledgeBaseName: kb.name,
      message: `${chapterInfo.chapterName} 完整内容（从片段${range.startChunk}到片段${range.endChunk - 1}）`,
      totalFound: results.reduce((s, r) => s + r.matchCount, 0),
      results, totalAvailable: kb.totalChunks || null,
      chapterQuery: true, chapterName: chapterInfo.chapterName,
      chapterRange: { fromChunk: range.startChunk, toChunk: range.endChunk - 1 },
    }
  }
  // ══════════════════════════════════════════════════

  async getMessages(sessionId: number, userId: number) {
    const session = await this.prisma.chatSessionV2.findUnique({ where: { id: sessionId } })
    if (!session) throw new NotFoundException('新版对话不存在')
    if (session.userId !== userId) throw new ForbiddenException('无权查看该对话')
    return this.prisma.chatMessageV2.findMany({
      where: { sessionId },
      orderBy: { sequence: 'asc' },
      select: { id: true, sessionId: true, role: true, content: true, sources: true, sequence: true, createdAt: true },
    })
  }

  /** 发送消息：统一语义检索、模型回答与可持续来源快照。 */
  async sendMessage(sessionId: number, userId: number, dto: SendMessageV2Dto) {
    const session = await this.prisma.chatSessionV2.findUnique({ where: { id: sessionId } })
    if (!session) throw new NotFoundException('新版对话不存在')
    if (session.userId !== userId) throw new ForbiddenException('无权操作该对话')

    const lastMsg = await this.prisma.chatMessageV2.findFirst({
      where: { sessionId }, orderBy: { sequence: 'desc' }, select: { sequence: true },
    })
    const nextSeq = lastMsg ? lastMsg.sequence + 1 : 1

    // 先生成完整回复，再原子写入一问一答，避免留下孤立用户消息。
    let assistantContent: string
    let queryDetail: any = null
    let responseSources: SourceCitation[] = []

    const greetingReply = this.getGreetingReply(dto.content)
    if (greetingReply) {
      assistantContent = greetingReply
    } else if (!session.knowledgeBaseId) {
      assistantContent = '请先选择知识库。当前没有可查询的课程资料。'
    } else {
      const accessibleIds = await getStudentAccessibleKbIds(this.prisma, userId)
      if (!accessibleIds.has(session.knowledgeBaseId)) {
        throw new ForbiddenException('您当前没有权限使用该知识库进行查询。')
      }
      try {
        if (!(await this.embedder.areKnowledgeBasesReady([session.knowledgeBaseId]))) {
          assistantContent = '当前教材的语义索引尚未就绪，请稍后再试。'
        } else {
          const documents = await this.prisma.knowledgeDocument.findMany({
            where: { knowledgeBaseId: session.knowledgeBaseId, qualityStatus: { not: 3 } },
            select: { id: true },
          })
          const documentIds = documents.map(document => document.id)
          const chunks = documentIds.length > 0
            ? await this.retrieval.retrieve(dto.content, [session.knowledgeBaseId], 8, documentIds)
            : []
          queryDetail = {
            queryPerformed: true,
            knowledgeBaseId: session.knowledgeBaseId,
            totalFound: chunks.length,
            retrievalMode: 'semantic',
          }
          if (chunks.length === 0) {
            assistantContent = '当前教材中没有找到足以支持这个问题的内容。你可以换一种说法再问。'
          } else {
            const candidateSources = await this.sourceCitations.resolve(chunks)
            responseSources = candidateSources.slice(0, 3)
            const activeModel = await this.prisma.aiModel.findFirst({
              where: { isActive: 1, connectionStatus: 1, allowStudentSelect: 1 },
              orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
              select: { id: true, displayName: true, name: true, fallbackModelId: true },
            })
            if (!activeModel) {
              assistantContent = '已找到教材原文，但当前没有可用的 AI 老师。请联系管理员启用模型。'
            } else {
              const historyMessages = this.needsConversationHistory(dto.content)
                ? await this.prisma.chatMessageV2.findMany({
                  where: { sessionId, sequence: { lt: nextSeq } },
                  orderBy: { sequence: 'desc' },
                  take: 10,
                  select: { role: true, content: true },
                })
                : []
              historyMessages.reverse()
              const normalizedHistory = historyMessages.map(message => ({
                role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
                content: message.content,
              }))
              const answerOptions = {
                subject: session.subject,
                teacherName: activeModel.displayName || activeModel.name || 'Seven老师',
                historyMessages: normalizedHistory,
                responseMode: 'direct_answer' as const,
              }
              let answer
              try {
                answer = await this.llm.answerWithModel(dto.content, chunks, activeModel.id, answerOptions)
              } catch (primaryError: any) {
                if (!activeModel.fallbackModelId) throw primaryError
                const fallbackModel = await this.prisma.aiModel.findFirst({
                  where: {
                    id: activeModel.fallbackModelId,
                    isActive: 1,
                    connectionStatus: 1,
                    allowStudentSelect: 1,
                  },
                  select: { id: true, displayName: true, name: true },
                })
                if (!fallbackModel) throw primaryError
                this.logger.warn(`[V2] 主模型 ${activeModel.id} 不可用，切换备用模型 ${fallbackModel.id}`)
                answer = await this.llm.answerWithModel(dto.content, chunks, fallbackModel.id, {
                  ...answerOptions,
                  teacherName: fallbackModel.displayName || fallbackModel.name || answerOptions.teacherName,
                })
              }
              assistantContent = answer.content
              responseSources = this.sourceCitations.selectForAnswer(assistantContent, candidateSources)
            }
          }
        }
      } catch (error: any) {
        this.logger.error(`[V2] 教材问答失败 session=${sessionId}: ${error?.message || error}`)
        assistantContent = '教材检索或 AI 老师暂时不可用，请稍后再试。'
      }
    }

    const { userMsg, assistantMsg } = await this.prisma.$transaction(async tx => {
      const userMsg = await tx.chatMessageV2.create({
        data: { sessionId, role: 'user', content: dto.content, sequence: nextSeq },
      })
      const assistantMsg = await tx.chatMessageV2.create({
        data: {
          sessionId,
          role: 'assistant',
          content: assistantContent,
          sources: responseSources as any,
          sequence: nextSeq + 1,
        },
      })
      await tx.chatSessionV2.update({
        where: { id: sessionId },
        data: { totalMessages: { increment: 2 }, updatedAt: new Date() },
      })
      return { userMsg, assistantMsg }
    })

    return {
      userMessage: { id: userMsg.id, sessionId: userMsg.sessionId, role: userMsg.role, content: userMsg.content, sequence: userMsg.sequence, createdAt: userMsg.createdAt },
      assistantMessage: {
        id: assistantMsg.id,
        sessionId: assistantMsg.sessionId,
        role: assistantMsg.role,
        content: assistantMsg.content,
        sources: responseSources,
        sequence: assistantMsg.sequence,
        createdAt: assistantMsg.createdAt,
      },
      queryDetail, // 前端可据此判断是否真实查询
    }
  }

  private getGreetingReply(content: string): string | null {
    const normalized = content.trim()
    const greetingPattern = /^(你好(?:呀|啊)?|您好|老师好|嗨|哈[喽啦]|hello|hi|好|好的|行|可以)[！!。.?？]*$/i
    if (!greetingPattern.test(normalized)) return null
    if (/^(好|好的|行|可以)/.test(normalized)) {
      return '好的。你可以继续问教材里的知识点，我会在回答下方附上可点击的原文来源。'
    }
    return '你好！我是 Seven 老师。当前可以帮你查询已选教材的章节、知识点和原文内容。你可以试试问：“本册教材有哪些章节？”'
  }

  private needsConversationHistory(content: string): boolean {
    const normalized = content.trim()
    if (/^(继续|接着|再讲|然后呢|上一题|上一步|刚才|你说的)/.test(normalized)) return true
    if (/^(这个|那个|它|其中)/.test(normalized) && normalized.length <= 12) return true
    return normalized.length <= 8 && /^(为什么|怎么|哪一步|什么意思)[？?]?$/.test(normalized)
  }
}
