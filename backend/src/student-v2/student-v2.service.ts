import { Injectable, Inject, Logger, NotFoundException, ForbiddenException, BadRequestException, ConflictException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { createHash } from 'crypto'
import { CreateSessionV2Dto, UpdateSessionV2Dto, SendMessageV2Dto, SelectKnowledgeBaseV2Dto, QueryKnowledgeBaseV2Dto, MESSAGE_FEEDBACK_CATEGORIES, SubmitMessageFeedbackV2Dto } from './dto/student-v2.dto'
import { getStudentAccessibleKbIds } from '../student/student-kb-access'
import { RetrievalService, type ChunkResult } from '../rag/retrieval.service'
import { LlmService } from '../rag/llm.service'
import { SourceCitation, SourceCitationService } from '../rag/source-citation.service'
import { EmbeddingService } from '../rag/embedding.service'
import { decrypt } from '../common/crypto.util'
import { ChatGatewayRouting } from '../learning-core/adapters/ai-gateway/chat-gateway-routing'
import type { LearningUnitEvidenceContext } from '../learning-core/compatibility/learning-unit-evidence-context'
import { CONTENT_SUPPLY, type ContentSupply } from '../learning-core/public/v1'
import {
  filterLegacyContentSources,
  toLegacyContentChunks,
  toLegacyContentSources,
} from './content-supply-compatibility'

class LearningEvidenceReplayRequired extends Error {}

@Injectable()
export class StudentV2Service {
  private readonly logger = new Logger(StudentV2Service.name)

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly retrieval: RetrievalService,
    private readonly llm: LlmService,
    private readonly sourceCitations: SourceCitationService,
    private readonly embedder: EmbeddingService,
    private readonly chatGatewayRouting: ChatGatewayRouting = ChatGatewayRouting.disabled(),
    @Inject(CONTENT_SUPPLY) private readonly contentSupply?: ContentSupply,
  ) {}

  private hasConfiguredApiKey(model: { provider: string; encryptedApiKey: string }): boolean {
    if (model.provider === 'ollama') return true
    const apiKey = decrypt(model.encryptedApiKey || '')
    return Boolean(
      apiKey
      && apiKey.length >= 10
      && !apiKey.includes('placeholder')
      && !apiKey.startsWith('encrypted:'),
    )
  }

  private hasExecutionRoute(model: {
    provider: string
    modelCode?: string
    encryptedApiKey?: string
  }): boolean {
    if (this.chatGatewayRouting.enabled) {
      return Boolean(this.chatGatewayRouting.resolve({
        provider: model.provider,
        modelCode: model.modelCode || '',
      }))
    }
    return this.hasConfiguredApiKey({
      provider: model.provider,
      encryptedApiKey: model.encryptedApiKey || '',
    })
  }

  private async findAvailableModelRecords(modelId?: number) {
    const where: any = {
      isActive: 1,
      allowStudentSelect: 1,
    }
    if (!this.chatGatewayRouting.enabled) where.connectionStatus = 1
    if (modelId !== undefined) where.id = modelId

    const select: any = {
      id: true,
      name: true,
      displayName: true,
      usageTag: true,
      isDefault: true,
      fallbackModelId: true,
      provider: true,
    }
    if (this.chatGatewayRouting.enabled) {
      select.modelCode = true
      select.maxTokensLimit = true
    } else {
      select.encryptedApiKey = true
    }

    const models: any[] = await (this.prisma.aiModel.findMany as any)({
      where,
      orderBy: [
        { isDefault: 'desc' },
        { sortOrder: 'asc' },
        { id: 'asc' },
      ],
      select,
    })
    return models.filter(model => this.hasExecutionRoute(model))
  }

  /** 统一展示已启用模型；未连通的仅展示状态，不允许学生选中。 */
  async getAvailableModels() {
    const select: any = {
      id: true,
      name: true,
      displayName: true,
      usageTag: true,
      isDefault: true,
      fallbackModelId: true,
      provider: true,
      allowStudentSelect: true,
      connectionStatus: true,
    }
    if (this.chatGatewayRouting.enabled) select.modelCode = true
    else select.encryptedApiKey = true

    const models: any[] = await (this.prisma.aiModel.findMany as any)({
      where: { isActive: 1 },
      orderBy: [
        { isDefault: 'desc' },
        { sortOrder: 'asc' },
        { id: 'asc' },
      ],
      select,
    })

    return models.map(model => {
      const displayName = model.displayName || model.name
      const hasRoute = this.hasExecutionRoute(model)
      const connectionAvailable = this.chatGatewayRouting.enabled || model.connectionStatus === 1
      const available = hasRoute && connectionAvailable && model.allowStudentSelect === 1
      const statusLabel = !hasRoute
        ? this.chatGatewayRouting.enabled
          ? '未配置 AI Gateway 模型别名'
          : '未配置 API Key'
        : !this.chatGatewayRouting.enabled && model.connectionStatus === 2
          ? '连接失败'
          : !this.chatGatewayRouting.enabled && model.connectionStatus !== 1
            ? '待连接测试'
            : model.allowStudentSelect !== 1
              ? '未开放学生使用'
              : '可用'
      return {
        id: model.id,
        displayName,
        usageTag: model.usageTag || null,
        label: model.usageTag ? `${displayName} - ${model.usageTag}` : displayName,
        isDefault: model.isDefault === 1,
        available,
        statusLabel,
      }
    })
  }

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

  private normalizeDocumentReference(value: unknown): string {
    return String(value || '')
      .normalize('NFKC')
      .toLocaleLowerCase('zh-CN')
      .replace(/【教材】|\.pdf$/gi, '')
      .replace(/[\s·•・*\/《》〈〉，,。.（）()\[\]“”"'【】—–_:]/g, '')
  }

  private selectDocumentsForExplicitReference<T extends { id: number; fileName: string }>(documents: T[], content: string): T[] {
    const normalizedContent = this.normalizeDocumentReference(content)
    const quotedReferences = [...String(content || '').matchAll(/《([^\n》]{2,200})》/g)]
      .map(match => this.normalizeDocumentReference(match[1]))
      .filter(Boolean)
    const embeddedReferences = documents
      .map(document => this.normalizeDocumentReference(document.fileName))
      .filter(reference => reference.length >= 6 && normalizedContent.includes(reference))
    const references = [...new Set([...quotedReferences, ...embeddedReferences])]
    if (references.length === 0) return documents
    const longestReferenceLength = Math.max(...references.map(reference => reference.length))
    const matched = documents.filter(document => {
      const normalizedFileName = this.normalizeDocumentReference(document.fileName)
      return references.some(reference => reference.length === longestReferenceLength
        && (normalizedFileName === reference
        || normalizedFileName.includes(reference)
        || reference.includes(normalizedFileName)))
    })
    return matched.length > 0 ? matched : documents
  }

  private async inferChapterQueryFromOutline(content: string, docIds: number[]) {
    if (!this.prisma.documentOutline?.findMany || docIds.length === 0) return null
    const normalizedContent = this.normalizeDocumentReference(content)
    const outlines = await this.prisma.documentOutline.findMany({
      where: { documentId: { in: docIds } },
      select: { chapterLabel: true, chapterTitle: true },
    })
    const matches = outlines.filter(outline => {
      const title = this.normalizeDocumentReference(outline.chapterTitle)
      return title.length >= 2 && normalizedContent.includes(title)
    })
    const chapterNames = [...new Set(matches.map(outline => outline.chapterLabel).filter(Boolean))]
    if (chapterNames.length !== 1) return null
    const chapterName = chapterNames[0]
    return {
      isChapter: true,
      chapterName,
      chapterNum: chapterName.replace(/^第|章$/g, ''),
      isDirectory: false,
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
    const scopedDocs = this.selectDocumentsForExplicitReference(allDocs, dto.content)
    const normalizedQuery = this.normalizeDocumentReference(dto.content)
    const hasExplicitDocumentScope = scopedDocs.some(document =>
      normalizedQuery.includes(this.normalizeDocumentReference(document.fileName)))
    const docIds = scopedDocs.map(d => d.id)
    if (docIds.length === 0) {
      return { queryPerformed: true, knowledgeBaseName: kb.name, message: '知识库中暂无可查询的资料内容。', results: [], totalAvailable: 0 }
    }

    // ★★★ 知识库结构/目录查询检测 ★★★
    // 识别"所有章节""章节目录""知识库目录""本书有哪些单元"等自然语言
    const kbStructurePattern = /(所有章节|章节目录|教材目录|所有目录|知识库.*目录|引用.*知识库.*目录|输出.*目录|全部章节|本书.*哪些|引用.*知识库.*章节|所有单元|目录.*全部|本册|本册教材|多少章节|全书.*结构|全书.*目录|有多少.*章|有多少.*单元|有什么.*章|有什么.*单元|列出.*章|列出.*单元|罗列.*章|罗列.*单元|(?:上册|下册|全册).*章节(?:内容|列表|结构|目录)?)/i
    const isKbStructureQuery = kbStructurePattern.test(dto.content)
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
    let chapterInfo = this.isChapterQuery(dto.content)
    if (!chapterInfo.isChapter && hasExplicitDocumentScope) {
      chapterInfo = await this.inferChapterQueryFromOutline(dto.content, docIds) || chapterInfo
    }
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
    if (fileNameTerms.length > 0 && !hasExplicitDocumentScope) {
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
    const isListingQuestion = /(有哪些|有什么|列举|列出|罗列|全部|所有|目录|章节).*(章|节|单元|课文|篇|知识点|考点|公式|定理)/.test(dto.content)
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
      select: { id: true, chunkIndex: true, content: true, documentId: true, metadata: true },
    })
    // ★ 优先从 DocumentOutline 读取结构化数据
    const outlines = await this.prisma.documentOutline.findMany({
      where: { documentId: { in: docIds } },
      include: { sections: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { chapterNo: 'asc' },
    })
    if (outlines.length > 0) {
      const chMap = new Map<string, { startChunk: number; endChunk: number; sections: string[] }>()
      for (const o of outlines) {
        let startChunk = o.chunkStartIndex
        let endChunk = o.chunkEndIndex
        let storedRangeValid = Number.isInteger(startChunk)
          && Number.isInteger(endChunk)
          && Number(endChunk) >= Number(startChunk)
        if (storedRangeValid && Number.isInteger(o.pageStart) && Number.isInteger(o.pageEnd)) {
          const storedChunks = allChunks.filter(chunk => chunk.documentId === o.documentId
            && chunk.chunkIndex >= Number(startChunk) && chunk.chunkIndex <= Number(endChunk))
          storedRangeValid = storedChunks.some(chunk => {
            const metadata = chunk.metadata && typeof chunk.metadata === 'object' && !Array.isArray(chunk.metadata)
              ? chunk.metadata as Record<string, unknown>
              : {}
            const pageStart = Number(metadata.pageStart)
            const pageEnd = Number(metadata.pageEnd || metadata.pageStart)
            return Number.isInteger(pageStart) && Number.isInteger(pageEnd)
              && pageEnd >= Number(o.pageStart) && pageStart <= Number(o.pageEnd)
          })
        }
        if (!storedRangeValid && Number.isInteger(o.pageStart) && Number.isInteger(o.pageEnd)) {
          const pageChunks = allChunks.filter(chunk => {
            if (chunk.documentId !== o.documentId) return false
            const metadata = chunk.metadata && typeof chunk.metadata === 'object' && !Array.isArray(chunk.metadata)
              ? chunk.metadata as Record<string, unknown>
              : {}
            const pageStart = Number(metadata.pageStart)
            const pageEnd = Number(metadata.pageEnd || metadata.pageStart)
            return Number.isInteger(pageStart) && Number.isInteger(pageEnd)
              && pageEnd >= Number(o.pageStart) && pageStart <= Number(o.pageEnd)
          })
          if (pageChunks.length > 0) {
            startChunk = Math.min(...pageChunks.map(chunk => chunk.chunkIndex))
            endChunk = Math.max(...pageChunks.map(chunk => chunk.chunkIndex))
          }
        }
        if (!Number.isInteger(startChunk) || !Number.isInteger(endChunk) || Number(endChunk) < Number(startChunk)) continue
        chMap.set(o.chapterLabel, {
          startChunk: Number(startChunk),
          endChunk: Number(endChunk),
          sections: o.sections.map(s => s.sectionNo + ' ' + s.sectionTitle),
        })
      }
      if (chMap.size > 0) return chMap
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
      const end = i + 1 < orderedChapters.length ? trueStart.get(orderedChapters[i + 1])! - 1 : lastChunkIdx
      chapterMap.set(ch, { startChunk: trueStart.get(ch)!, endChunk: end, sections: [] })
    }

    const sectionPattern = /^\s*\d+\s+\S.*$/gm
    for (const [chName, range] of chapterMap) {
      const chText = allChunks.filter(c => c.chunkIndex >= range.startChunk && c.chunkIndex <= range.endChunk).map(c => c.content).join('\n')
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
      where: { documentId: { in: docIds }, chunkIndex: { gte: range.startChunk, lte: range.endChunk } },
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
      let previousContent = ''
      const cleanedChunks = docChunks.map(c => {
        let content = c.content
        const targetIndex = content.indexOf(chapterInfo.chapterName)
        if (targetIndex >= 0) content = content.substring(targetIndex)
        const nextChapter = [...content.matchAll(/第[一二三四五六七八九十百零]+章/g)]
          .find(match => match[0] !== chapterInfo.chapterName)
        if (nextChapter?.index != null) content = content.substring(0, nextChapter.index)
        if (previousContent) {
          const overlap = previousContent.slice(-180)
          content = `${overlap}${content}`
        }
        previousContent = content
        return { chunkIndex: c.chunkIndex, content: content.substring(0, 1500), matchType: 'chapter_content', score: 1500 }
      })

      results.push({ fileName: docName, matchCount: cleanedChunks.length, topScore: 1500, chunks: cleanedChunks })
    }

    return {
      queryPerformed: true, knowledgeBaseName: kb.name,
      message: `${chapterInfo.chapterName} 完整内容（从片段${range.startChunk}到片段${range.endChunk}）`,
      totalFound: results.reduce((s, r) => s + r.matchCount, 0),
      results, totalAvailable: kb.totalChunks || null,
      chapterQuery: true, chapterName: chapterInfo.chapterName,
      chapterRange: { fromChunk: range.startChunk, toChunk: range.endChunk },
    }
  }
  // ══════════════════════════════════════════════════

  async getMessages(sessionId: number, userId: number) {
    const session = await this.prisma.chatSessionV2.findUnique({ where: { id: sessionId } })
    if (!session) throw new NotFoundException('新版对话不存在')
    if (session.userId !== userId) throw new ForbiddenException('无权查看该对话')
    const messages = await this.prisma.chatMessageV2.findMany({
      where: { sessionId },
      orderBy: { sequence: 'asc' },
      select: {
        id: true,
        sessionId: true,
        role: true,
        content: true,
        sources: true,
        sequence: true,
        createdAt: true,
        feedbacks: {
          where: { userId },
          take: 1,
          select: {
            id: true,
            rating: true,
            category: true,
            detail: true,
            reviewStatus: true,
            updatedAt: true,
          },
        },
      },
    })
    return messages.map(({ feedbacks, ...message }) => ({
      ...message,
      feedback: feedbacks[0] || null,
    }))
  }

  /** 保存可复现的回答快照；同一用户对同一回答重复提交时更新原记录。 */
  async submitMessageFeedback(messageId: number, userId: number, dto: SubmitMessageFeedbackV2Dto) {
    const message = await this.prisma.chatMessageV2.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        sessionId: true,
        role: true,
        content: true,
        sources: true,
        sequence: true,
        session: { select: { userId: true, subject: true, knowledgeBaseId: true } },
      },
    })
    if (!message) throw new NotFoundException('AI 回答不存在')
    if (message.session.userId !== userId) throw new ForbiddenException('无权反馈该回答')
    if (message.role !== 'assistant') throw new BadRequestException('只能对 AI 回答提交反馈')
    if (dto.rating === 'NOT_HELPFUL' && !MESSAGE_FEEDBACK_CATEGORIES.includes(dto.category as any)) {
      throw new BadRequestException('请选择不满意的原因')
    }

    const question = await this.prisma.chatMessageV2.findFirst({
      where: { sessionId: message.sessionId, role: 'user', sequence: { lt: message.sequence } },
      orderBy: { sequence: 'desc' },
      select: { id: true, content: true },
    })
    const isNegative = dto.rating === 'NOT_HELPFUL'
    const category = isNegative ? dto.category! : null
    const detail = isNegative ? dto.detail?.trim() || null : null
    const correction = isNegative ? dto.correction?.trim() || null : null
    const snapshot = {
      questionMessageId: question?.id || null,
      rating: dto.rating,
      category,
      detail,
      correction,
      questionSnapshot: question?.content || '',
      answerSnapshot: message.content,
      sourcesSnapshot: message.sources as any,
      subject: message.session.subject,
      knowledgeBaseId: message.session.knowledgeBaseId,
      reviewStatus: isNegative ? 'PENDING' : 'NOT_REQUIRED',
    }

    return this.prisma.chatMessageFeedbackV2.upsert({
      where: { messageId_userId: { messageId, userId } },
      create: {
        messageId,
        userId,
        sessionId: message.sessionId,
        ...snapshot,
      },
      update: snapshot,
      select: {
        id: true,
        rating: true,
        category: true,
        detail: true,
        correction: true,
        reviewStatus: true,
        updatedAt: true,
      },
    })
  }

  /** 发送消息：统一语义检索、模型回答与可持续来源快照。 */
  async sendMessage(
    sessionId: number,
    userId: number,
    dto: SendMessageV2Dto,
    evidenceContext?: LearningUnitEvidenceContext,
  ) {
    const session = await this.prisma.chatSessionV2.findUnique({ where: { id: sessionId } })
    if (!session) throw new NotFoundException('新版对话不存在')
    if (session.userId !== userId) throw new ForbiddenException('无权操作该对话')

    const replay = await this.findEvidenceReplay(sessionId, userId, dto, evidenceContext)
    if (replay) return replay

    const requestedModel = dto.modelId == null
      ? null
      : (await this.findAvailableModelRecords(dto.modelId))[0] || null
    if (dto.modelId != null && !requestedModel) {
      throw new BadRequestException('该 AI 老师当前不可用')
    }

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
      const requiresSemanticIndex = this.retrieval.requiresSemanticIndex?.(dto.content) ?? true
      // Nest 运行时始终注入 ContentSupply；未注入仅保留给旧单元测试和兼容调用。
      // 目录、章节定位和语义检索必须走同一个内容规则源，不能再按检索模式旁路。
      const usesContentSupply = Boolean(this.contentSupply)
      if (!usesContentSupply) {
        const accessibleIds = await getStudentAccessibleKbIds(this.prisma, userId)
        if (!accessibleIds.has(session.knowledgeBaseId)) {
          throw new ForbiddenException('您当前没有权限使用该知识库进行查询。')
        }
      }
      try {
        if (!usesContentSupply && requiresSemanticIndex
          && !(await this.embedder.areKnowledgeBasesReady([session.knowledgeBaseId]))) {
          assistantContent = '当前教材的语义索引尚未就绪，请稍后再试。'
        } else {
          const historyMessages = this.needsConversationHistory(dto.content)
            ? await this.prisma.chatMessageV2.findMany({
              where: { sessionId, sequence: { lt: nextSeq } },
              orderBy: { sequence: 'desc' },
              take: 10,
              select: { role: true, content: true, sources: true },
            })
            : []
          historyMessages.reverse()
          const normalizedHistory = historyMessages.map(message => ({
            role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
            content: message.content,
          }))
          const retrievalQuestion = this.buildContextualRetrievalQuestion(dto.content, normalizedHistory)
          let retrievedChunks: ChunkResult[] = []
          let suppliedSources: SourceCitation[] | undefined
          let retrievalMode: 'section_location' | 'outline' | 'semantic' = 'semantic'
          let supplyFailure: string | null = null

          if (usesContentSupply) {
            const resolution = await this.contentSupply!.resolve({
              requesterRef: `student:${userId}`,
              contentRef: `knowledge-base:${session.knowledgeBaseId}`,
              query: retrievalQuestion,
              sourceRefs: this.resolveConversationDocumentRefs(historyMessages),
              limit: 8,
            })
            if (resolution.status === 'ready') {
              retrievedChunks = toLegacyContentChunks(resolution)
              suppliedSources = toLegacyContentSources(resolution)
              retrievalMode = resolution.retrievalMode
            } else if (resolution.status === 'not_accessible') {
              throw new ForbiddenException('您当前没有权限使用该知识库进行查询。')
            } else if (resolution.status === 'not_ready') {
              supplyFailure = '当前教材的语义索引尚未就绪，请稍后再试。'
            } else {
              supplyFailure = '教材检索或 AI 老师暂时不可用，请稍后再试。'
            }
          } else {
            const availableDocuments = await this.prisma.knowledgeDocument.findMany({
              where: { knowledgeBaseId: session.knowledgeBaseId, qualityStatus: { not: 3 } },
              select: { id: true },
            })
            const availableDocumentIds = availableDocuments.map(document => document.id)
            const historyDocumentIds = this.resolveConversationDocumentIds(historyMessages, availableDocumentIds)
            const documentIds = historyDocumentIds.length > 0 ? historyDocumentIds : availableDocumentIds
            if (historyDocumentIds.length > 0) {
              this.logger.log(`[V2] 会话追问锁定教材文档: ${historyDocumentIds.join(',')}`)
            }
            retrievedChunks = documentIds.length > 0
              ? await this.retrieval.retrieve(retrievalQuestion, [session.knowledgeBaseId], 8, documentIds)
              : []
            retrievalMode = this.retrieval.isDeterministicSectionLocationRequest?.(retrievalQuestion)
              ? 'section_location'
              : this.retrieval.isDeterministicOutlineRequest?.(retrievalQuestion)
                ? 'outline'
                : 'semantic'
          }
          const questionScopedChunks = this.filterChunksToExplicitQuestionScope(retrievedChunks, retrievalQuestion)
          const chunks = this.filterChunksToConversationScope(questionScopedChunks, historyMessages, dto.content)
          if (supplyFailure) {
            assistantContent = supplyFailure
          } else {
            queryDetail = {
            queryPerformed: true,
            knowledgeBaseId: session.knowledgeBaseId,
            totalFound: chunks.length,
            retrievalMode,
            }
          if (chunks.length === 0) {
            assistantContent = '当前教材中没有找到足以支持这个问题的内容。你可以换一种说法再问。'
          } else if (this.retrieval.isMissingChapterResult?.(chunks)) {
            assistantContent = chunks[0].content
            responseSources = []
          } else {
            const candidateSources = suppliedSources
              ? filterLegacyContentSources(suppliedSources, chunks)
              : await this.sourceCitations.resolve(chunks)
            responseSources = candidateSources.slice(0, 3)
            const deterministicOutline = chunks.every(chunk => chunk.chunkId <= 0)
              && (this.retrieval.isDeterministicOutlineRequest?.(retrievalQuestion) ?? false)
            if (deterministicOutline) {
              assistantContent = this.buildDeterministicOutlineAnswer(dto.content, chunks, responseSources)
            } else if (this.retrieval.isDeterministicSectionLocationResult?.(chunks)) {
              assistantContent = this.buildDeterministicSectionLocationAnswer(dto.content, responseSources)
            } else {
              const activeModel = requestedModel || (await this.findAvailableModelRecords())[0] || null
              if (!activeModel) {
                assistantContent = '已找到教材原文，但当前没有可用的 AI 老师。请联系管理员启用模型。'
              } else {
                const answerOptions = {
                  subject: session.subject,
                  teacherName: activeModel.displayName || activeModel.name || 'Seven老师',
                  historyMessages: normalizedHistory,
                  responseMode: 'direct_answer' as const,
                }
                let answer
                if (this.chatGatewayRouting.enabled) {
                  const modelAlias = this.chatGatewayRouting.resolve({
                    provider: activeModel.provider,
                    modelCode: activeModel.modelCode,
                  })
                  if (!modelAlias) throw new Error('AI Gateway model alias is not configured')
                  answer = await this.llm.answerWithGatewayModel(
                    dto.content,
                    chunks,
                    modelAlias,
                    activeModel.maxTokensLimit || 65536,
                    answerOptions,
                  )
                } else {
                  try {
                    answer = await this.llm.answerWithModel(dto.content, chunks, activeModel.id, answerOptions)
                  } catch (primaryError: any) {
                    const fallbackModel = activeModel.fallbackModelId
                      ? (await this.findAvailableModelRecords(activeModel.fallbackModelId))[0] || null
                      : String(activeModel.provider).toLowerCase() === 'moonshot'
                        ? (await this.findAvailableModelRecords()).find(model => (
                            model.id !== activeModel.id
                            && String(model.provider).toLowerCase() === 'deepseek'
                          )) || null
                        : null
                    if (!fallbackModel) throw primaryError
                    this.logger.warn(`[V2] 主模型 ${activeModel.id} 不可用，切换备用模型 ${fallbackModel.id}`)
                    answer = await this.llm.answerWithModel(dto.content, chunks, fallbackModel.id, {
                      ...answerOptions,
                      teacherName: fallbackModel.displayName || fallbackModel.name || answerOptions.teacherName,
                    })
                  }
                }
                assistantContent = answer.content
                responseSources = this.sourceCitations.selectForAnswer(assistantContent, candidateSources)
              }
            }
          }
          }
        }
      } catch (error: any) {
        if (error instanceof ForbiddenException) throw error
        this.logger.error(`[V2] 教材问答失败 session=${sessionId}: ${error?.message || error}`)
        assistantContent = '教材检索或 AI 老师暂时不可用，请稍后再试。'
      }
    }

    let transactionResult
    try {
      transactionResult = await this.prisma.$transaction(async tx => {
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
        let evidenceRefs: string[] = []
        if (evidenceContext?.record) {
          const contentRefs = [...new Set(responseSources.flatMap(source => [
            source.knowledgeBaseId ? `knowledge-base:${source.knowledgeBaseId}` : '',
            source.documentId ? `document:${source.documentId}` : '',
            source.chunkId ? `chunk:${source.chunkId}` : '',
          ]).filter(Boolean))]
          const receipt = await evidenceContext.record(tx, [{
            idempotencyKey: evidenceContext.idempotencyKey,
            learnerRef: `student:${userId}`,
            behaviorType: 'tutor_answered',
            source: { type: 'learning_unit', ref: evidenceContext.conversationRef },
            contentRefs,
            knowledgePointRefs: [],
            occurredAt: evidenceContext.occurredAt,
            result: {
              status: 'completed',
              stateVersion: nextSeq + 1,
              ...(queryDetail
                ? {
                    retrieval: {
                      knowledgeBaseRef: `knowledge-base:${queryDetail.knowledgeBaseId}`,
                      totalFound: queryDetail.totalFound,
                      mode: queryDetail.retrievalMode,
                    },
                  }
                : {}),
            },
            evidence: {
              refs: [
                `student-v2-message:${userMsg.id}`,
                `student-v2-message:${assistantMsg.id}`,
              ],
              inputHash: this.hashAskInput(dto),
            },
          }], {
            requestId: evidenceContext.requestId,
            correlationId: evidenceContext.correlationId,
            ...(evidenceContext.causationId ? { causationId: evidenceContext.causationId } : {}),
          })
          const result = receipt.results[0]
          if (result.status !== 'recorded') throw new LearningEvidenceReplayRequired()
          evidenceRefs = [result.evidenceRef]
        }
        return { userMsg, assistantMsg, evidenceRefs }
      })
    } catch (error) {
      if (!(error instanceof LearningEvidenceReplayRequired)
        && !this.isPrismaUniqueConflict(error)) throw error
      const replay = await this.findEvidenceReplay(sessionId, userId, dto, evidenceContext)
      if (!replay) {
        if (error instanceof LearningEvidenceReplayRequired) {
          throw new ConflictException({
            code: 'LEARNING_EVIDENCE_IDEMPOTENCY_CONFLICT',
            message: '学习事实幂等键已被不同内容使用',
          })
        }
        throw error
      }
      return replay
    }
    const { userMsg, assistantMsg, evidenceRefs } = transactionResult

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
      evidenceRefs,
      evidenceCorrelationId: evidenceContext?.correlationId,
    }
  }

  private async findEvidenceReplay(
    sessionId: number,
    userId: number,
    dto: SendMessageV2Dto,
    evidenceContext?: LearningUnitEvidenceContext,
  ) {
    if (!evidenceContext?.query) return null
    const query = await evidenceContext.query({
      learnerRef: `student:${userId}`,
      idempotencyKey: evidenceContext.idempotencyKey,
      limit: 1,
    })
    const record = query.records[0]
    if (!record) return null
    if (record.behaviorType !== 'tutor_answered'
      || record.source.ref !== evidenceContext.conversationRef
      || record.evidence?.inputHash !== this.hashAskInput(dto)) {
      throw new ConflictException({
        code: 'LEARNING_EVIDENCE_IDEMPOTENCY_CONFLICT',
        message: '学习事实幂等键已被不同内容使用',
      })
    }
    const messageIds = (record.evidence.refs || []).map(ref => this.readEvidenceMessageId(ref))
    if (messageIds.length !== 2) throw new Error('learning_evidence_message_refs_invalid')
    const messages = await this.prisma.chatMessageV2.findMany({
      where: { sessionId, id: { in: messageIds } },
      orderBy: { sequence: 'asc' },
    })
    const userMsg = messages.find(message => message.role === 'user')
    const assistantMsg = messages.find(message => message.role === 'assistant')
    if (!userMsg || !assistantMsg) throw new Error('learning_evidence_messages_not_found')
    const retrieval = record.result.retrieval
    return {
      userMessage: {
        id: userMsg.id,
        sessionId: userMsg.sessionId,
        role: userMsg.role,
        content: userMsg.content,
        sequence: userMsg.sequence,
        createdAt: userMsg.createdAt,
      },
      assistantMessage: {
        id: assistantMsg.id,
        sessionId: assistantMsg.sessionId,
        role: assistantMsg.role,
        content: assistantMsg.content,
        sources: (assistantMsg.sources || []) as unknown as SourceCitation[],
        sequence: assistantMsg.sequence,
        createdAt: assistantMsg.createdAt,
      },
      queryDetail: retrieval
        ? {
            queryPerformed: true as const,
            knowledgeBaseId: this.readEvidenceNumericRef(retrieval.knowledgeBaseRef, 'knowledge-base'),
            totalFound: retrieval.totalFound,
            retrievalMode: retrieval.mode,
          }
        : null,
      evidenceRefs: [record.evidenceRef],
      evidenceCorrelationId: record.correlationId,
    }
  }

  private hashAskInput(dto: SendMessageV2Dto): string {
    return createHash('sha256').update(JSON.stringify({
      content: dto.content,
      modelId: dto.modelId ?? null,
    })).digest('hex')
  }

  private isPrismaUniqueConflict(error: unknown): boolean {
    return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'P2002')
  }

  private readEvidenceMessageId(ref: string): number {
    return this.readEvidenceNumericRef(ref, 'student-v2-message')
  }

  private readEvidenceNumericRef(ref: string, prefix: string): number {
    const value = Number(ref.slice(prefix.length + 1))
    if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
      throw new Error(`invalid_${prefix}_reference`)
    }
    return value
  }

  private buildDeterministicOutlineAnswer(
    question: string,
    chunks: Array<{ content: string }>,
    sources: SourceCitation[],
  ): string {
    const outline = chunks
      .map(chunk => this.selectRequestedOutlineBlock(question, chunk.content))
      .filter(Boolean)
      .join('\n\n')
    const labels = sources.map(source => `[${source.citationLabel}]`).join('')
    return `${outline}${labels ? `\n\n教材来源：${labels}` : ''}`
  }

  /**
   * 指代式追问必须沿用上一条已展示来源的单一教材，避免同一知识库内
   * 不同册本中相同的“第一章/第三章”被混检。若上一条回答引用多册，
   * 则不擅自猜测，交回常规检索处理。
   */
  private resolveConversationDocumentIds(
    historyMessages: Array<{ role: string; sources?: unknown }>,
    availableDocumentIds: number[],
  ): number[] {
    const available = new Set(availableDocumentIds)
    for (const message of [...historyMessages].reverse()) {
      if (message.role !== 'assistant' || !Array.isArray(message.sources)) continue
      const documentIds = [...new Set(message.sources
        .map((source: any) => Number(source?.documentId))
        .filter(documentId => Number.isInteger(documentId) && available.has(documentId)))]
      if (documentIds.length === 1) return documentIds
      if (documentIds.length > 1) return []
    }
    return []
  }

  private resolveConversationDocumentRefs(
    historyMessages: Array<{ role: string; sources?: unknown }>,
  ): string[] {
    for (const message of [...historyMessages].reverse()) {
      if (message.role !== 'assistant' || !Array.isArray(message.sources)) continue
      const refs = [...new Set(message.sources
        .map((source: any) => Number(source?.documentId))
        .filter(documentId => Number.isInteger(documentId) && documentId > 0)
        .map(documentId => `document:${documentId}`))]
      return refs.length === 1 ? refs : []
    }
    return []
  }

  private filterChunksToConversationScope<T extends { documentId: number; sectionCode?: string }>(
    chunks: T[],
    historyMessages: Array<{ role: string; sources?: unknown }>,
    currentQuestion = '',
  ): T[] {
    const latestAssistantWithSources = [...historyMessages].reverse().find(message => (
      message.role === 'assistant' && Array.isArray(message.sources) && message.sources.length > 0
    ))
    if (!latestAssistantWithSources || !Array.isArray(latestAssistantWithSources.sources)) return chunks

    let scopes = latestAssistantWithSources.sources
      .map((source: any) => ({
        documentId: Number(source?.documentId),
        sectionCode: String(source?.sectionCode || '').trim(),
      }))
      .filter(scope => Number.isInteger(scope.documentId) && scope.sectionCode && scope.sectionCode !== '0')
    const explicitSectionCode = currentQuestion.match(/\b\d+(?:-\d+){1,3}\b/)?.[0]
    if (explicitSectionCode) {
      scopes = scopes.map(scope => ({ ...scope, sectionCode: explicitSectionCode }))
    }
    if (scopes.length === 0) return chunks

    const scopedChunks = chunks.filter(chunk => {
      const sectionCode = String(chunk.sectionCode || '').trim()
      if (!sectionCode || sectionCode === '0') return true
      return scopes.some(scope => (
        scope.documentId === chunk.documentId
        && (sectionCode === scope.sectionCode
          || scope.sectionCode.startsWith(`${sectionCode}-`)
          || sectionCode.startsWith(`${scope.sectionCode}-`))
      ))
    })
    return scopedChunks
  }

  private filterChunksToExplicitQuestionScope<T extends {
    documentId: number
    sectionCode?: string
    sectionPath?: string
  }>(chunks: T[], question: string): T[] {
    const normalize = (value: string) => value
      .toLowerCase()
      .replace(/[\s，。、“”"「」《》()（）·：:；;、—–_-]/g, '')
    const normalizedQuestion = normalize(question)
    const matchedScopes = chunks
      .map(chunk => {
        const leaf = String(chunk.sectionPath || '').split('/').at(-1)?.trim() || ''
        const title = leaf.replace(
          /^(?:(?:第\s*)?[一二三四五六七八九十百零〇\d]+(?:章|单元|节|课)?|unit\s*\d+|lesson\s*\d+)[*．.\s、-]*/i,
          '',
        )
        return {
          documentId: chunk.documentId,
          sectionCode: String(chunk.sectionCode || '').trim(),
          title: normalize(title),
        }
      })
      .filter(scope => (
        scope.sectionCode
        && scope.sectionCode !== '0'
        && scope.title.length >= 2
        && normalizedQuestion.includes(scope.title)
      ))
    if (matchedScopes.length === 0) return chunks

    return chunks.filter(chunk => {
      const sectionCode = String(chunk.sectionCode || '').trim()
      if (!sectionCode || sectionCode === '0') return true
      return matchedScopes.some(scope => (
        scope.documentId === chunk.documentId
        && (sectionCode === scope.sectionCode
          || scope.sectionCode.startsWith(`${sectionCode}-`)
          || sectionCode.startsWith(`${scope.sectionCode}-`))
      ))
    })
  }

  private buildDeterministicSectionLocationAnswer(
    question: string,
    sources: SourceCitation[],
  ): string {
    const source = sources.find(item => item.sectionCode && item.pageStart) || sources[0]
    if (!source) return '当前教材中没有找到可核验的章节定位。'
    const quoted = [...question.matchAll(/(?:「([^」\n]{2,160})」|[“"]([^”"\n]{2,120})[”"])/g)]
      .map(match => (match[1] || match[2]).trim())
      .filter(Boolean)
      .at(-1)
    const target = quoted || source.section || '该目录项'
    const chapter = source.chapter || '教材对应章节'
    const pageLine = source.pageStart && source.pageEnd
      ? `- **PDF 物理页范围**：第 ${source.pageStart}–${source.pageEnd} 页${source.pageStart === source.pageEnd ? '（单页）' : ''}`
      : `- **PDF 物理页范围**：${source.pageStart ? `第 ${source.pageStart} 页起` : '未标注'}`
    return [
      `“${target}”属于**${chapter}**。`,
      '',
      `- **章节编号**：${source.sectionCode || '未标注'}`,
      pageLine,
      `- **教材来源**：[${source.citationLabel}]`,
    ].join('\n')
  }

  private selectRequestedOutlineBlock(question: string, content: string): string {
    const lines = content.trim().split('\n')
    const rootPattern = /^(?:第\s*[一二三四五六七八九十百\d]+\s*(?:章|单元)|(?:BRIDGING\s+)?UNIT\s+\d+|WELCOME\s+UNIT)/i
    const rootIndices = lines
      .map((line, index) => ({ line, index }))
      .filter(item => rootPattern.test(item.line))
    if (rootIndices.length === 0) return content.trim()

    const explicit = question.match(/(?:第\s*[一二三四五六七八九十百\d]+\s*(?:章|单元)|(?:BRIDGING\s+)?UNIT\s+\d+|WELCOME\s+UNIT)/i)?.[0]
    const normalize = (value: string) => value.replace(/\s+/g, '').toLocaleLowerCase('zh-CN')
    const requested = explicit
      ? rootIndices.find(item => normalize(item.line).startsWith(normalize(explicit)))
      : /最后一个(?:单元|\s*Unit)/i.test(question)
        ? [...rootIndices].reverse().find(item => /(?:单元|\bUNIT\b)/i.test(item.line))
        : undefined
    if (!requested) return content.trim()

    const next = rootIndices.find(item => item.index > requested.index)
    return lines.slice(requested.index, next?.index ?? lines.length).join('\n').trim()
  }

  private getGreetingReply(content: string): string | null {
    const normalized = content.trim()
    if (/^(?:我)?准备好了[！!。.?？]*$/.test(normalized)) {
      return '好，我们开始。你可以直接问教材章节、知识点或一道具体问题，我会同时给出可点击的原文来源。'
    }
    const greetingPattern = /^(你好(?:呀|啊)?|您好|老师好|嗨|哈[喽啦]|hello|hi|好|好的|行|可以)[！!。.?？]*$/i
    if (!greetingPattern.test(normalized)) return null
    if (/^(好|好的|行|可以)/.test(normalized)) {
      return '好的。你可以继续问教材里的知识点，我会在回答下方附上可点击的原文来源。'
    }
    return '你好！我是 Seven 老师。当前可以帮你查询已选教材的章节、知识点和原文内容。你可以试试问：“本册教材有哪些章节？”'
  }

  private needsConversationHistory(content: string): boolean {
    const normalized = content.trim()
    if (/\b\d+(?:-\d+){1,3}\b/.test(normalized)
      && /(?:你)?少了|是什么|原文|哪一页|哪页|来源/.test(normalized)) return true
    if (/^(?:输出完整的?|具体的?章节(?:是|有|包括|分别)?什么|一共(?:有)?多少(?:章|章节|单元|节课|课))[！!。.?？]*$/.test(normalized)) return true
    if (/^(?:请)?(?:告诉我|给我).*(?:原文|出处|哪一页)/.test(normalized)) return true
    if (/^(继续|接着|再讲|然后呢|上一题|上一步|刚才|你说的)/.test(normalized)) return true
    if (/^(这个|那个|它|其中)/.test(normalized) && normalized.length <= 12) return true
    if (/^(这个|那个|它|其中).*(?:章|单元|节|目录|多少|哪些|小节|课文)/.test(normalized)) return true
    if (/^(这个|那个|它|其中).*(属于|第几章|第几节|第几小节|原文|哪一页)/.test(normalized)) return true
    if (/^(这个|那个|它|其中).*(表达|含义|意思|作用|主旨|思想感情|说明|体现|表现|出处|作者|讲了|为什么|怎么)/.test(normalized)) return true
    return normalized.length <= 8 && /^(为什么|怎么|哪一步|什么意思)[？?]?$/.test(normalized)
  }

  private buildContextualRetrievalQuestion(
    content: string,
    historyMessages: Array<{ role: 'user' | 'assistant'; content: string }>,
  ): string {
    if (!this.needsConversationHistory(content)) return content
    const previousUserMessages = [...historyMessages].reverse()
      .filter(message => message.role === 'user' && message.content.trim())
    const concreteReferenceQuestion = previousUserMessages.find(message => (
      !this.getGreetingReply(message.content)
      && (/[《“"][^》”"\n]{2,120}[》”"]/.test(message.content)
        || /\b\d+(?:-\d+){1,3}\b/.test(message.content))
    ))?.content.trim()
    const previousUserQuestion = concreteReferenceQuestion || previousUserMessages.find(message => (
      !this.needsConversationHistory(message.content)
      && !this.getGreetingReply(message.content)
    ))?.content.trim() || previousUserMessages[0]?.content.trim()
    return previousUserQuestion ? `${previousUserQuestion}\n追问：${content.trim()}` : content
  }
}
