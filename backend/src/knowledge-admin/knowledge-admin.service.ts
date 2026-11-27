import { Injectable, Inject, NotFoundException, BadRequestException, ConflictException, ForbiddenException, Logger, Optional, ServiceUnavailableException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { CreateKnowledgeBaseDto, UpdateKnowledgeBaseDto } from './dto/knowledge-admin.dto'
import * as path from 'path'
import * as fs from 'fs'
import * as crypto from 'crypto'
import * as iconv from 'iconv-lite'
import { v4 as uuidv4 } from 'uuid'
import { DocumentParserService } from '../document-parser/document-parser.service'
import { BlockifyService } from '../blockify/blockify.service'
import { EmbeddingService } from '../rag/embedding.service'
import { OutlineService } from '../outline/outline.service'
import { DocumentImportService } from './document-import.service'
import { KnowledgeDocumentProcessingService } from './knowledge-document-processing.service'
import { buildFeedbackEvidenceBundle } from './benchmark-feedback-evidence'
import { AcceptedWriteCommand, DocumentVersionWriteCutover } from './document-version-write-cutover.service'
import { DOCUMENT_VERSION_SOURCE_STORAGE, DocumentVersionSourceStorage } from './document-versioning.ports'
import { DocumentVersionReaderService } from './document-version-reader.service'
// yauzl: use require for CommonJS compatibility
// eslint-disable-next-line @typescript-eslint/no-var-requires
const yauzl = require('yauzl')
const renderPdfPage = promisify(execFile)
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

// ─── Encoding utilities ───

/**
 * CJK Unified Ideographs and commonly used CJK characters.
 */
const CJK_RE = /[㐀-䶿一-鿿豈-﫿]/

function hasCJK(s: string): boolean {
  return CJK_RE.test(s)
}

/**
 * Does the string contain any non-ASCII characters?
 * Used to detect encoding corruption: if a string has non-ASCII chars
 * but NO CJK chars, it's almost certainly garbled and needs decoding.
 */
function hasNonAscii(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) > 127) return true
  }
  return false
}

/**
 * Safely fix garbled Chinese filename caused by the Node.js/HTTP latin1-vs-UTF-8 mismatch.
 *
 * When a browser sends a multipart upload, the `Content-Disposition` header's
 * `filename` parameter contains UTF-8 bytes.  Node.js HTTP parser reads headers
 * as latin1, so each UTF-8 byte becomes a separate latin1 character
 * (e.g. "第八章" → "ç¬¬å «ç« ").
 *
 * This reverses that: Buffer.from(garbled, 'latin1').toString('utf8')
 *
 * Heuristic:
 * 1. If the name already contains valid CJK → no fix needed.
 * 2. If the name is pure ASCII → no encoding issue.
 * 3. Otherwise (non-ASCII but no CJK) → try latin1→utf8 fix.
 *    If the fixed version has CJK, use it. Otherwise keep original.
 */
export function normalizeFileName(raw: string): string {
  if (!raw || hasCJK(raw)) {
    return raw
  }

  if (!hasNonAscii(raw)) {
    return raw
  }

  try {
    const fixed = Buffer.from(raw, 'latin1').toString('utf8')
    console.log(`[UPLOAD encoding] raw=${raw} fixed=${fixed}`)

    if (hasCJK(fixed)) {
      return fixed
    }

    // Fix didn't produce CJK — log warning and keep original
    console.warn('[UPLOAD encoding] WARNING: latin1→utf8 produced no CJK:', raw, '->', fixed)
    return raw
  } catch (e) {
    console.error('[UPLOAD encoding] ERROR fixing name:', raw, e)
    return raw
  }
}

/**
 * Decode a ZIP entry name correctly, handling CJK encoding.
 *
 * yauzl decodes entry names as:
 * - UTF-8 if bit 11 (language encoding flag) is set (modern ZIPs) → already correct
 * - CP437 if bit 11 is NOT set (legacy ZIPs) → needs re-encoding
 *
 * Chinese Windows ZIPs typically do NOT set bit 11 and encode names in GBK.
 * yauzl interprets them as CP437, producing garbled box-drawing characters.
 *
 * The heuristic:
 * 1. If entry name already has CJK → was UTF-8 decoded, return as-is.
 * 2. If pure ASCII → no issue, return as-is.
 * 3. Otherwise (non-ASCII but no CJK → garbled) → try CP437→bytes→GBK decode.
 * 4. If GBK fails or doesn't produce CJK, try latin1→utf8 as fallback.
 */
export function decodeZipEntryName(rawCp437: string): string {
  if (hasCJK(rawCp437)) {
    return rawCp437
  }

  if (!hasNonAscii(rawCp437)) {
    return rawCp437
  }

  // Try GBK (most common for Chinese Windows ZIPs)
  try {
    const rawBuf = iconv.encode(rawCp437, 'cp437')
    const gbkName = iconv.decode(rawBuf, 'gbk')
    if (hasCJK(gbkName)) {
      console.log(`[ZIP entry] cp437->gbk: ${rawCp437.substring(0, 20)} -> ${gbkName.substring(0, 20)}`)
      return gbkName
    }
  } catch (e) {
    console.warn('[ZIP entry] iconv CP437/GBK failed:', e)
  }

  // Fallback: try latin1→utf8 (in case CP437 detection was wrong)
  try {
    const rawBuf = Buffer.from(rawCp437, 'latin1')
    const utf8Name = rawBuf.toString('utf8')
    if (hasCJK(utf8Name)) {
      console.log(`[ZIP entry] latin1->utf8: ${rawCp437.substring(0, 20)} -> ${utf8Name.substring(0, 20)}`)
      return utf8Name
    }
  } catch (e) {
    console.warn('[ZIP entry] latin1/utf8 fallback failed:', e)
  }

  // Last resort: return original
  console.warn('[ZIP entry] Using original name (no decode found):', rawCp437.substring(0, 30))
  return rawCp437
}

/**
 * Validate a ZIP entry path is safe (no path traversal).
 */
function isSafePath(baseDir: string, entryPath: string): boolean {
  const resolved = path.resolve(baseDir, entryPath)
  return resolved.startsWith(path.resolve(baseDir))
}

function sanitizeZipPath(entryName: string): string {
  return entryName
    .replace(/\\/g, '/')
    .replace(/^(\.\.\/)+/g, '')
    .replace(/\/+(\.\.\/)+/g, '/')
    .replace(/^\.\.+/, '')
    .replace(/\/+/g, '/')
}

// ─── Service ───

@Injectable()
export class KnowledgeAdminService {
  private readonly logger = new Logger(KnowledgeAdminService.name)
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly parser: DocumentParserService,
    private readonly blockifyService: BlockifyService,
    private readonly embedder: EmbeddingService,
    private readonly outlineService: OutlineService,
    private readonly documentImport: DocumentImportService,
    @Optional() private readonly documentVersionReader?: DocumentVersionReaderService,
    @Optional() private readonly documentVersionWriteCutover?: DocumentVersionWriteCutover,
    @Optional() @Inject(DOCUMENT_VERSION_SOURCE_STORAGE) private readonly documentVersionSourceStorage?: DocumentVersionSourceStorage,
    @Optional() private readonly documentProcessing?: KnowledgeDocumentProcessingService,
  ) {}

  async getBenchmarkFeedback(page = 1, pageSize = 20, reviewStatus = 'PENDING') {
    const safePage = Math.max(1, Number(page) || 1)
    const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 20))
    const where = reviewStatus ? { reviewStatus } : {}
    const [total, feedbacks] = await Promise.all([
      this.prisma.chatMessageFeedbackV2.count({ where }),
      this.prisma.chatMessageFeedbackV2.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (safePage - 1) * safePageSize,
        take: safePageSize,
      }),
    ])
    return {
      items: feedbacks.map(buildFeedbackEvidenceBundle),
      total,
      page: safePage,
      pageSize: safePageSize,
    }
  }

  async findAll(query: {
    page?: number; pageSize?: number; keyword?: string;
    isActive?: string; status?: string;
    subjectId?: string; gradeId?: string; textbookId?: string;
  }) {
    const page = query.page || 1
    const pageSize = query.pageSize || 20
    try {
      const where: any = {}
      if (query.keyword) {
        where.OR = [{ name: { contains: query.keyword } }, { description: { contains: query.keyword } }]
      }
      if (query.isActive === 'true') where.isActive = 1
      else if (query.isActive === 'false') where.isActive = 0
      if (query.status !== undefined && query.status !== '') {
        where.status = Number(query.status)
      }
      if (query.subjectId !== undefined && query.subjectId !== '') {
        where.subjectId = Number(query.subjectId)
      }
      if (query.gradeId !== undefined && query.gradeId !== '') {
        where.gradeId = Number(query.gradeId)
      }
      if (query.textbookId !== undefined && query.textbookId !== '') {
        where.textbookId = Number(query.textbookId)
      }

      const [list, total] = await Promise.all([
        this.prisma.knowledgeBase.findMany({
          where,
          skip: (page - 1) * pageSize, take: pageSize,
          include: {
            grade: { select: { name: true } },
            subject: { select: { name: true } },
            textbook: { select: { name: true } },
            _count: { select: { documents: true, instructions: true } },
            prompt: { select: { name: true, systemPrompt: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.knowledgeBase.count({ where }),
      ])

      // 获取所有 KB 的默认绑定指令
      const defaultBindings = await this.prisma.knowledgeBaseInstruction.findMany({
        where: { isDefault: 1, knowledgeBaseId: { in: list.map(kb => kb.id) } },
        include: { instruction: { select: { id: true, name: true } } },
      })
      const instructionMap = new Map<number, { id: number; name: string }>()
      for (const b of defaultBindings) {
        instructionMap.set(b.knowledgeBaseId, { id: b.instruction.id, name: b.instruction.name })
      }

      const resultList = list.map(kb => ({
        ...kb,
        instructionCount: instructionMap.has(kb.id) ? 1 : 0,
        currentInstructionName: instructionMap.get(kb.id)?.name || null,
      }))

      return { list: resultList, total, page, pageSize }
    } catch (e) {
      this.logger.error('findAll failed:', e)
      throw e
    }
  }

  /**
   * Get all KBs with their current default instruction status.
   * Used by prompt-admin to show which KBs are available for binding.
   */
  async getAvailableForInstruction(instructionId?: number) {
    const kbs = await this.prisma.knowledgeBase.findMany({
      where: { isActive: 1 },
      select: {
        id: true, name: true,
        subject: { select: { name: true } },
        grade: { select: { name: true } },
        textbook: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    // Get all default bindings (N:N table)
    const defaults = await this.prisma.knowledgeBaseInstruction.findMany({
      where: { isDefault: 1 },
      include: { instruction: { select: { id: true, name: true } } },
    })
    const defaultMap = new Map<number, { id: number; name: string }>()
    for (const d of defaults) {
      if (!defaultMap.has(d.knowledgeBaseId)) {
        defaultMap.set(d.knowledgeBaseId, { id: d.instruction.id, name: d.instruction.name })
      }
    }

    // Also check 1:1 prompt bindings (backward compat)
    const oneToOne = await this.prisma.knowledgePrompt.findMany({
      where: { knowledgeBaseId: { not: null } },
      select: { id: true, name: true, knowledgeBaseId: true },
    })
    for (const p of oneToOne) {
      if (p.knowledgeBaseId && !defaultMap.has(p.knowledgeBaseId)) {
        defaultMap.set(p.knowledgeBaseId, { id: p.id, name: p.name })
      }
    }

    return kbs.map(kb => {
      const currentDefault = defaultMap.get(kb.id)
      const isSelf = currentDefault?.id === instructionId
      return {
        id: kb.id,
        name: kb.name,
        subject: kb.subject?.name || null,
        grade: kb.grade?.name || null,
        textbook: kb.textbook?.name || null,
        currentDefaultInstructionId: currentDefault?.id || null,
        currentDefaultInstructionName: currentDefault?.name || null,
        occupied: !!currentDefault && !isSelf,
        selectable: !currentDefault || !!isSelf,
      }
    })
  }

  async findOne(id: number, actorId?: number, activeRole?: string) {
    const kb = await this.prisma.knowledgeBase.findUnique({
      where: { id },
      include: {
        grade: true, subject: true, textbook: true,
        prompt: true,
        documents: {
          include: {
            outlines: {
              include: { sections: { orderBy: { sortOrder: 'asc' } } },
              orderBy: { sortOrder: 'asc' },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        creator: { select: { name: true } },
        instructions: {
          include: {
            instruction: { select: { id: true, name: true, systemPrompt: true, status: true, updatedAt: true } },
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
    })
    if (!kb) throw new NotFoundException('知识库不存在')
    const documents = await Promise.all(kb.documents.map(async document => {
      if (!document.currentReadyVersionId) return document
      if (!Number.isSafeInteger(actorId) || (actorId as number) < 1 || !this.documentVersionReader || !activeRole) {
        throw new ForbiddenException('无权读取该知识库的文档版本')
      }
      await this.documentVersionReader.authorizeDocument(document.id, `user:${actorId}`, activeRole)
      const version = await this.prisma.knowledgeDocumentVersion.findFirst({
        where: { id: document.currentReadyVersionId, documentId: document.id, status: 'ready' },
        include: { outlines: { include: { sections: { orderBy: { sortOrder: 'asc' } } }, orderBy: { sortOrder: 'asc' } } },
      })
      if (!version) throw new ConflictException('versioned_document_content_not_ready')
      const structured = (version.artifactManifest as Record<string, any> | null)?.structuredTextbook
      if (structured?.schemaVersion !== 'xiangyang.structured-textbook-rag/v3') {
        return { ...document, versionRef: version.versionRef, outlines: version.outlines }
      }
      // Share the immutable manifest projection with RAG chapter navigation.
      const outlines = await this.outlineService.getOutline(document.id, version.id)
      return { ...document, versionRef: version.versionRef, structuredTextbookAvailable: true, outlines }
    }))
    // 展平指令列表（从 N:N 关联表获取）
    const instructions = kb.instructions?.map(b => ({
      id: b.instruction.id,
      name: b.instruction.name,
      systemPrompt: b.instruction.systemPrompt,
      status: b.instruction.status,
      isDefault: b.isDefault,
      sortOrder: b.sortOrder,
      updatedAt: b.instruction.updatedAt,
    })) || []
    // 如果有一对一绑定的 prompt 且不在 instructions 列表中，兜底追加
    if (kb.prompt && !instructions.some(i => i.id === kb.prompt!.id)) {
      instructions.unshift({
        id: kb.prompt.id,
        name: kb.prompt.name,
        systemPrompt: kb.prompt.systemPrompt,
        status: kb.prompt.status,
        isDefault: 1,
        sortOrder: 0,
        updatedAt: kb.prompt.updatedAt,
      })
    }
    return { ...kb, documents, instructions }
  }

  async create(dto: CreateKnowledgeBaseDto, userId: number) {
    const data: any = {
      name: dto.name, description: dto.description || null,
      gradeId: dto.gradeId || null, subjectId: dto.subjectId || null,
      textbookId: dto.textbookId || null, isActive: dto.isActive ?? 1,
      createdById: userId,
    }
    const kb = await this.prisma.knowledgeBase.create({ data })
    await this.reorderKnowledgeBases()

    if (dto.promptName || dto.systemPrompt) {
      try {
        await this.prisma.knowledgePrompt.create({
          data: {
            knowledgeBaseId: kb.id,
            name: dto.promptName || `${dto.name}指令`,
            systemPrompt: dto.systemPrompt || '你是学科老师，请根据知识库内容回答学生问题。',
            createdById: userId,
          },
        })
      } catch (e) {
        this.logger.error('Create prompt failed:', e)
      }
    }

    return this.prisma.knowledgeBase.findUnique({
      where: { id: kb.id }, include: { prompt: true, subject: true, grade: true },
    })
  }

  async update(id: number, dto: UpdateKnowledgeBaseDto) {
    const existing = await this.prisma.knowledgeBase.findUnique({ where: { id } })
    if (!existing) throw new NotFoundException('知识库不存在')

    const data: any = {}
    if (dto.name !== undefined) data.name = dto.name
    if (dto.description !== undefined) data.description = dto.description
    if (dto.gradeId !== undefined) data.gradeId = dto.gradeId
    if (dto.subjectId !== undefined) data.subjectId = dto.subjectId
    if (dto.textbookId !== undefined) data.textbookId = dto.textbookId
    if (dto.isActive !== undefined) data.isActive = dto.isActive
    if (dto.status !== undefined) data.status = dto.status

    await this.prisma.knowledgeBase.update({ where: { id }, data })

    // 指令绑定：通过 promptId 单条关联（N:N 表）
    if (dto.promptId !== undefined) {
      // 清除旧的默认绑定
      await this.prisma.knowledgeBaseInstruction.deleteMany({
        where: { knowledgeBaseId: id, isDefault: 1 },
      })
      if (dto.promptId) {
        const prompt = await this.prisma.knowledgePrompt.findUnique({ where: { id: dto.promptId } })
        if (!prompt) throw new BadRequestException('指令不存在')
        await this.prisma.knowledgeBaseInstruction.create({
          data: { knowledgeBaseId: id, instructionId: dto.promptId, isDefault: 1, sortOrder: 0 },
        })
      }
    }

    if (dto.promptName !== undefined || dto.systemPrompt !== undefined) {
      const existingPrompt = await this.prisma.knowledgePrompt.findUnique({ where: { knowledgeBaseId: id } })
      if (existingPrompt) {
        await this.prisma.knowledgePrompt.update({
          where: { knowledgeBaseId: id },
          data: {
            ...(dto.promptName !== undefined && { name: dto.promptName }),
            ...(dto.systemPrompt !== undefined && { systemPrompt: dto.systemPrompt }),
          },
        })
      } else if (dto.systemPrompt) {
        await this.prisma.knowledgePrompt.create({
          data: {
            knowledgeBaseId: id,
            name: dto.promptName || `${existing.name}指令`,
            systemPrompt: dto.systemPrompt || '',
            createdById: existing.createdById,
          },
        })
      }
      if (dto.promptName !== undefined) data.promptName = dto.promptName
    }

    return this.prisma.knowledgeBase.findUnique({
      where: { id }, include: { prompt: true, grade: true, subject: true, textbook: true },
    })
  }

  /**
   * 获取删除预览：展示删除知识库将影响的范围
   * 用户确认后再实际执行 remove()
   */
  async getDeletePreview(id: number) {
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id } })
    if (!kb) throw new NotFoundException('知识库不存在')

    const docCount = await this.prisma.knowledgeDocument.count({ where: { knowledgeBaseId: id } })
    const chunkCount = await this.prisma.knowledgeChunk.count({ where: { document: { knowledgeBaseId: id } } })
    const embedCount = await this.prisma.knowledgeEmbedding.count({ where: { chunk: { document: { knowledgeBaseId: id } } } })
    const target = this.embedder.getTarget()
    const eligibleChunkCount = await this.prisma.knowledgeChunk.count({
      where: { document: { knowledgeBaseId: id, qualityStatus: { not: 3 } } },
    })
    const compatibleEmbeddingCount = await this.prisma.knowledgeEmbedding.count({
      where: {
        embeddingModel: target.model,
        dimension: target.dimension,
        chunk: { document: { knowledgeBaseId: id, qualityStatus: { not: 3 } } },
      },
    })
    const outlineCount = await this.prisma.documentOutline.count({ where: { document: { knowledgeBaseId: id } } })
    const projectCount = await this.prisma.projectKnowledgeBase.count({ where: { knowledgeBaseId: id } })

    // ChatSession.selectedKbIds 是 JSON 数组字符串，逐行扫描
    const allSessions = await this.prisma.chatSession.findMany({
      where: { selectedKbIds: { not: null } },
      select: { id: true, selectedKbIds: true },
    })
    const sessionCount = allSessions.filter(s => {
      try { const ids: number[] = JSON.parse(s.selectedKbIds || '[]'); return ids.includes(id) } catch { return false }
    }).length

    const courseCount = await this.prisma.course.count({ where: { defaultKnowledgeBaseId: id } })
    const promptCount = await this.prisma.knowledgePrompt.count({ where: { knowledgeBaseId: id } })
    const permCount = await this.prisma.knowledgeBasePermission.count({ where: { knowledgeBaseId: id } })
    const instCount = await this.prisma.knowledgeBaseInstruction.count({ where: { knowledgeBaseId: id } })

    // 课程中引用该 KB 的 prompt（需要同步清理）
    const prompt = await this.prisma.knowledgePrompt.findFirst({
      where: { knowledgeBaseId: id },
      select: { id: true, name: true },
    })
    const coursePromptCount = prompt
      ? await this.prisma.course.count({ where: { defaultPromptId: prompt.id } })
      : 0

    // 获取文档文件名列表（展示用）
    const docFiles = await this.prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId: id },
      select: { fileName: true, filePath: true, fileSizeBytes: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })

    return {
      knowledgeBaseId: id,
      name: kb.name,
      description: kb.description,
      stats: {
        documents: docCount,
        chunks: chunkCount,
        embeddings: embedCount,
        eligibleChunks: eligibleChunkCount,
        compatibleEmbeddings: compatibleEmbeddingCount,
        targetEmbeddingModel: target.model,
        targetEmbeddingDimension: target.dimension,
        targetEmbeddingReady: kb.embeddingStatus === 2
          && eligibleChunkCount > 0
          && compatibleEmbeddingCount === eligibleChunkCount,
        outlines: outlineCount,
        physicalFiles: docFiles.length,
        projectBindings: projectCount,
        chatSessionBindings: sessionCount,
        courseBindings: courseCount,
        promptBindings: promptCount,
        permissionRecords: permCount,
        instructionBindings: instCount,
        linkedCoursePromptRefs: coursePromptCount,
      },
      hasLinkedPrompt: !!prompt,
      linkedPromptName: prompt?.name || null,
      docFileSamples: docFiles.map(d => ({ fileName: d.fileName, size: d.fileSizeBytes })),
    }
  }

  async remove(id: number) {
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id },
      include: { _count: { select: { documents: true, projectKbs: true, permissions: true, instructions: true } } },
    })
    if (!kb) throw new NotFoundException('知识库不存在')

    // ─── 1. 统计引用（事务前完成） ───
    const projectCount = await this.prisma.projectKnowledgeBase.count({ where: { knowledgeBaseId: id } })
    const courseCount = await this.prisma.course.count({ where: { defaultKnowledgeBaseId: id } })
    const permCount = await this.prisma.knowledgeBasePermission.count({ where: { knowledgeBaseId: id } })
    const instCount = await this.prisma.knowledgeBaseInstruction.count({ where: { knowledgeBaseId: id } })

    // 1a. 获取关联的 KnowledgePrompt（需额外清理）
    const linkedPrompt = await this.prisma.knowledgePrompt.findFirst({
      where: { knowledgeBaseId: id },
      select: { id: true, name: true, versions: { select: { id: true } } },
    })
    const coursePromptRefCount = linkedPrompt
      ? await this.prisma.course.count({ where: { defaultPromptId: linkedPrompt.id } })
      : 0

    // 1b. ChatSession.selectedKbIds — 用 JSON 精确解析，避免 contains 误匹配
    const allSessions = await this.prisma.chatSession.findMany({
      where: { selectedKbIds: { not: null } },
      select: { id: true, selectedKbIds: true },
    })
    const sessionsToClean = allSessions.filter(s => {
      try { const ids: number[] = JSON.parse(s.selectedKbIds || '[]'); return ids.includes(id) } catch { return false }
    })

    // 1c. 获取所有文档的物理文件路径
    const docs = await this.prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId: id },
      select: { id: true, filePath: true, fileName: true },
    })
    await this.assertVersionedRootsAreNotDeleted(docs.map(doc => doc.id))

    this.logger.log(`[deleteKB] ═══ 开始彻底删除知识库 ═══`)
    this.logger.log(`[deleteKB] id=${id} name=${kb.name}`)
    this.logger.log(`[deleteKB] 文档=${kb._count.documents} 文件=${docs.length} 项目=${projectCount} 会话=${sessionsToClean.length} 课程=${courseCount}`)
    this.logger.log(`[deleteKB] 权限=${permCount} 指令=${instCount} 关联Prompt=${linkedPrompt?.name || '无'} 课程Prompt引用=${coursePromptRefCount}`)

    // ─── 2. 事务：业务数据清理（全部成功或全部回滚） ───
    // ⚠️ 关键设计：删除 KnowledgeBase 会触发 Prisma 级联删除
    //   KnowledgeBase → KnowledgeDocument(级联) → KnowledgeChunk(级联) → KnowledgeEmbedding(级联)
    //   KnowledgeBase → KnowledgeDocument(级联) → DocumentContent(级联)
    //   KnowledgeBase → KnowledgeDocument(级联) → DocumentOutline(级联) → DocumentSection(级联)
    //   KnowledgeBase → ProjectKnowledgeBase(级联, 双方)
    //   KnowledgeBase → KnowledgeBasePermission(级联)
    //   KnowledgeBase → KnowledgeBaseInstruction(级联)
    //   KnowledgeBase → KnowledgePrompt(SetNull → 手动处理)
    await this.prisma.$transaction(async (tx: any) => {
      try {
        // 2a. 解除课程对 KB 的引用
        if (courseCount > 0) {
          await tx.course.updateMany({
            where: { defaultKnowledgeBaseId: id },
            data: { defaultKnowledgeBaseId: null },
          })
          this.logger.log(`[deleteKB] ✅ 已解除 ${courseCount} 个课程的 KB 引用`)
        }

        // 2b. 解除课程对关联 Prompt 的引用（Prompt 将被删除）
        if (linkedPrompt && coursePromptRefCount > 0) {
          await tx.course.updateMany({
            where: { defaultPromptId: linkedPrompt.id },
            data: { defaultPromptId: null },
          })
          this.logger.log(`[deleteKB] ✅ 已解除 ${coursePromptRefCount} 个课程的 Prompt 引用`)
        }

        // 2c. 清理 ChatSession.selectedKbIds（精确 JSON 解析，不含 contains 误匹配）
        for (const s of sessionsToClean) {
          try {
            const ids: number[] = JSON.parse(s.selectedKbIds || '[]')
            const filtered = ids.filter((kbId: number) => kbId !== id)
            await tx.chatSession.update({
              where: { id: s.id },
              data: { selectedKbIds: filtered.length > 0 ? JSON.stringify(filtered) : null },
            })
          } catch (parseErr: any) {
            this.logger.warn(`[deleteKB] 会话 ${s.id} 解析 selectedKbIds 失败: ${parseErr.message}`)
          }
        }
        this.logger.log(`[deleteKB] ✅ 已清理 ${sessionsToClean.length} 个会话中的 KB 引用`)

        // 2d. 清理项目关联（级联会处理，但显式处理确保日志清晰）
        if (projectCount > 0) {
          await tx.projectKnowledgeBase.deleteMany({ where: { knowledgeBaseId: id } })
        }

        // 2e. 清理权限记录
        if (permCount > 0) {
          await tx.knowledgeBasePermission.deleteMany({ where: { knowledgeBaseId: id } })
        }

        // 2f. 清理指令绑定
        if (instCount > 0) {
          await tx.knowledgeBaseInstruction.deleteMany({ where: { knowledgeBaseId: id } })
        }

        // 2g. 处理关联的 KnowledgePrompt（SetNull → 主动删除）
        if (linkedPrompt) {
          // 先删除 Prompt 版本
          if (linkedPrompt.versions?.length > 0) {
            await tx.knowledgePromptVersion.deleteMany({
              where: { promptId: linkedPrompt.id },
            })
          }
          // 再删除 Prompt 本身
          await tx.knowledgePrompt.delete({ where: { id: linkedPrompt.id } })
          this.logger.log(`[deleteKB] ✅ 已删除关联 Prompt: ${linkedPrompt.name} (id=${linkedPrompt.id})`)
        }

        // 2h. 删除知识库本体（Prisma 级联：docs→chunks→embeddings→contents→outlines）
        await tx.knowledgeBase.delete({ where: { id } })
        this.logger.log(`[deleteKB] ✅ 知识库本体已删除（含级联数据）`)
      } catch (txErr: any) {
        this.logger.error(`[deleteKB] ❌ 事务执行失败，正在回滚: ${txErr.message}`)
        throw txErr // 抛出以触发 Prisma 回滚
      }
    })

    // ─── 3. 删除物理文件（事务外：文件系统不可回滚） ───
    let deletedFiles = 0, failedFiles = 0
    for (const doc of docs) {
      if (doc.filePath) {
        try {
          if (fs.existsSync(doc.filePath)) {
            fs.unlinkSync(doc.filePath)
            deletedFiles++
            this.logger.log(`[deleteKB] 已删除文件: ${doc.fileName} (${doc.filePath})`)
          }
        } catch (e: any) {
          failedFiles++
          this.logger.warn(`[deleteKB] ⚠️ 文件删除失败: ${doc.filePath} - ${e.message}`)
        }
      }
    }

    this.logger.log(`[deleteKB] 清理物理文件: ${deletedFiles} 成功, ${failedFiles} 失败`)

    // ─── 4. 残留验证 ───
    const residualDocs = await this.prisma.knowledgeDocument.count({ where: { knowledgeBaseId: id } })
    const residualChunks = await this.prisma.knowledgeChunk.count({ where: { document: { knowledgeBaseId: id } } })
    const residualEmb = await this.prisma.knowledgeEmbedding.count({ where: { chunk: { document: { knowledgeBaseId: id } } } })
    const residualSessions = allSessions.filter(s => {
      try { const ids: number[] = JSON.parse(s.selectedKbIds || '[]'); return ids.includes(id) } catch { return false }
    }).length

    let residualWarnings: string[] = []
    if (residualDocs > 0) residualWarnings.push(`残留文档: ${residualDocs}`)
    if (residualChunks > 0) residualWarnings.push(`残留chunks: ${residualChunks}`)
    if (residualEmb > 0) residualWarnings.push(`残留embeddings: ${residualEmb}`)
    if (residualSessions > 0) residualWarnings.push(`残留会话引用: ${residualSessions}`)

    if (residualWarnings.length === 0) {
      this.logger.log(`[deleteKB] ✅ 残留验证通过，知识库已彻底清除`)
    } else {
      this.logger.warn(`[deleteKB] ⚠️ 残留检测: ${residualWarnings.join(', ')}`)
    }

    return {
      message: '知识库已彻底删除',
      detail: {
        knowledgeBaseId: id,
        name: kb.name,
        deletedDocuments: docs.length,
        deletedFiles,
        failedFiles,
        clearedSessions: sessionsToClean.length,
        clearedCourses: courseCount,
        clearedProjects: projectCount,
        deletedPrompt: linkedPrompt?.name || null,
        clearedCoursePromptRefs: coursePromptRefCount,
        residualWarnings: residualWarnings.length > 0 ? residualWarnings : undefined,
      },
    }
  }

  /**
   * 批量删除知识库
   */
  async batchRemove(ids: number[]) {
    const results: { id: number; name: string; success: boolean; message: string }[] = []
    for (const id of ids) {
      try {
        const result = await this.remove(id)
        results.push({ id, name: (result as any)?.detail?.name || '未知', success: true, message: '删除成功' })
      } catch (e: any) {
        results.push({ id, name: '未知', success: false, message: e.message || '删除失败' })
      }
    }
    const succeeded = results.filter(r => r.success).length
    const failed = results.filter(r => !r.success)
    this.logger.log(`[batchRemove] 批量删除知识库: 成功 ${succeeded} 项${failed.length > 0 ? `，失败 ${failed.length} 项` : ''}`)
    return { message: `成功删除 ${succeeded} 个知识库${failed.length > 0 ? `，${failed.length} 个删除失败` : ''}`, succeeded, failed, results }
  }

  // ─── Documents ───

  async getDocuments(kbId: number) {
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id: kbId } })
    if (!kb) throw new NotFoundException('知识库不存在')
    return this.prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId: kbId },
      orderBy: { createdAt: 'desc' },
    })
  }

  /**
   * Batch upload multiple files into a knowledge base.
   * Fixes garbled Chinese filenames via normalizeFileName.
   */
  async uploadDocuments(kbId: number, files: Express.Multer.File[], userId: number) {
    if (DocumentVersionWriteCutover.isEnabled()) {
      if (!this.documentVersionWriteCutover) throw new ConflictException('版本化创建 capability 未装配')
      const docs: AcceptedWriteCommand['document'][] = []
      const duplicates: string[] = []
      for (const file of files) {
        const fileName = normalizeFileName(file.originalname)
        const accepted = await this.documentVersionWriteCutover.accept({
          entryKind: 'upload', knowledgeBaseId: kbId, actorId: userId,
          incomingPath: file.path, fileName,
          fileType: fileName.split('.').pop()?.toLowerCase() || 'unknown',
        })
        if (!accepted.document) throw new ConflictException('版本化上传根文档不可用')
        if (accepted.duplicate) duplicates.push(fileName)
        docs.push({ ...accepted.document, chunkStatus: 0, totalChunks: 0 })
        void this.documentVersionWriteCutover.compile(accepted.commandRef).catch(error => {
          this.logger.warn(`[versioned upload] compiler failed for ${accepted.commandRef}: ${error instanceof Error ? error.message : 'unknown_error'}`)
        })
      }
      return {
        total: docs.length, docs,
        ...(duplicates.length ? { duplicates, message: '成功受理 ' + docs.length + ' 个文件，' + duplicates.length + ' 个重复文件已关联既有文档' } : {}),
      }
    }
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id: kbId } })
    if (!kb) throw new NotFoundException('知识库不存在')

    const docs: any[] = []
    const duplicates: string[] = []
    const errors: string[] = []

    for (const file of files) {
      const realName = normalizeFileName(file.originalname)
      // 计算真实文件哈希用于去重
      const fileBuffer = fs.readFileSync(file.path)
      const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex')

      // 检查同一知识库中是否已存在相同哈希的文件
      const existing = await this.prisma.knowledgeDocument.findFirst({
        where: { knowledgeBaseId: kbId, fileHash },
      })
      if (existing) {
        duplicates.push(realName)
        // 删除已上传的临时文件
        try { fs.unlinkSync(file.path) } catch {}
        continue
      }

      this.logger.log(`[UPLOAD] fileName: ${realName} len: ${realName.length}`)
      this.logger.log(`[UPLOAD] filePath: ${file.path} len: ${file.path.length}`)
      this.logger.log(`[UPLOAD] fileHash: ${fileHash} len: ${fileHash.length}`)

      const doc = await this.prisma.knowledgeDocument.create({
        data: {
          knowledgeBaseId: kbId,
          fileName: realName,
          fileType: realName.split('.').pop()?.toLowerCase() || 'unknown',
          fileSizeBytes: file.size,
          filePath: file.path,
          fileHash: fileHash,
          uploadedById: userId,
        },
      })
      docs.push(doc)
    }

    // HTTP 只保存原始文件并落任务；重解析、OCR、校验和向量化由可恢复 worker 执行。
    const jobs = await Promise.all(docs.map(doc => this.enqueueDocumentProcessing({
      documentId: doc.id, requestedById: userId, strategy: 'automatic',
    })))

    const result: any = { total: docs.length, docs, jobs, message: `已受理 ${docs.length} 个文件，正在后台解析、校验并生成向量` }
    if (duplicates.length > 0) {
      result.duplicates = duplicates
      result.message = `成功上传 ${docs.length} 个文件，${duplicates.length} 个重复文件已跳过：${duplicates.join('、')}`
    }
    return result
  }

  /**
   * Upload a ZIP file, extract it using yauzl, and import all supported
   * files into the knowledge base document table.
   *
   * Handles:
   * - Chinese filenames (GBK encoding for Windows ZIPs)
   * - Multi-level directory structures
   * - Path traversal prevention
   * - Encrypted ZIP detection
   */
  async uploadZip(kbId: number, file: Express.Multer.File, userId: number) {
    try {
      return await this._uploadZipImpl(kbId, file, userId)
    } catch (e: any) {
      this.logger.error(`[ZIP SERVICE ERROR] name: ${e.name || 'UnknownError'}`)
      this.logger.error(`[ZIP SERVICE ERROR] message: ${e.message || ''}`)
      this.logger.error(`[ZIP SERVICE ERROR] stack: ${(e.stack || '').split('\n').slice(0, 6).join('\n')}`)
      this.logger.error(`[ZIP SERVICE ERROR] file: ${file.originalname} path: ${file.path} size: ${file.size}`)
      // Ensure filesystem cleanup
      try { fs.unlinkSync(file.path) } catch {}
      throw e
    }
  }

  async _uploadZipImpl(kbId: number, file: Express.Multer.File, userId: number) {
    const kb = await this.prisma.knowledgeBase.findUnique({ where: { id: kbId } })
    if (!kb) throw new NotFoundException('知识库不存在')

    const allowedExt = new Set(['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.xls', '.csv'])
    const uploadBase = path.join(__dirname, '../../uploads')
    const extractDir = path.join(uploadBase, 'extracted_' + Date.now())
    if (!fs.existsSync(extractDir)) fs.mkdirSync(extractDir, { recursive: true })

    // Read ZIP into buffer to avoid filesystem encoding issues
    let zipData: Buffer
    try {
      zipData = fs.readFileSync(file.path)
    } catch (e: any) {
      try { fs.unlinkSync(file.path) } catch {}
      throw new BadRequestException('ZIP文件读取失败')
    }

    this.logger.log(`[ZIP] file size: ${zipData.length} bytes`)

    // Parse ZIP with yauzl
    const entries: Array<{ position: number; name: string; size: number; data: Buffer }> = []

    try {
      await new Promise<void>((resolve, reject) => {
        yauzl.fromBuffer(zipData, { lazyEntries: true, validateEntrySizes: false }, (err, zipfile) => {
          if (err) {
            this.logger.error(`[ZIP] yauzl open error: ${err.message}`)
            reject(new BadRequestException('ZIP文件解析失败，请检查文件是否损坏'))
            return
          }

          this.logger.log(`[ZIP] yauzl opened successfully, entries count: ${zipfile.entryCount}`)

          if (!zipfile) {
            reject(new BadRequestException('ZIP文件解析失败'))
            return
          }

          zipfile.readEntry()

          let archivePosition = 0
          zipfile.on('entry', (entry) => {
            const position = archivePosition++
            // Check for encrypted ZIP
            if (entry.generalPurposeBitFlag & 0x01) {
              this.logger.warn(`[ZIP] Encrypted entry detected: ${entry.fileName}`)
              // Skip encrypted entries, continue
              zipfile.readEntry()
              return
            }

            if (entry.uncompressedSize === 0) {
              // Directory entry or empty file - skip
              zipfile.readEntry()
              return
            }

            // Decode entry name
            const decodedName = decodeZipEntryName(entry.fileName)
            this.logger.log(`[ZIP entryName raw] ${entry.fileName}`)
            this.logger.log(`[ZIP entryName fixed] ${decodedName}`)

            const sanitizedName = sanitizeZipPath(decodedName)
            const ext = path.extname(sanitizedName).toLowerCase()

            if (!allowedExt.has(ext)) {
              zipfile.readEntry()
              return
            }

            if (!isSafePath(extractDir, sanitizedName)) {
              this.logger.warn(`[ZIP] Path traversal blocked: ${sanitizedName}`)
              zipfile.readEntry()
              return
            }

            // Extract to buffer
            const chunks: Buffer[] = []
            zipfile.openReadStream(entry, (readErr, readStream) => {
              if (readErr || !readStream) {
                this.logger.warn(`[ZIP] Failed to open read stream: ${sanitizedName}`)
                zipfile.readEntry()
                return
              }

              readStream.on('data', (chunk: Buffer) => chunks.push(chunk))
              readStream.on('end', () => {
                const fileData = Buffer.concat(chunks)
                entries.push({ position, name: sanitizedName, size: entry.uncompressedSize, data: fileData })
                zipfile.readEntry()
              })
              readStream.on('error', () => {
                zipfile.readEntry()
              })
            })
          })

          zipfile.on('end', () => {
            this.logger.log(`[ZIP] All entries processed, total files: ${entries.length}`)
            resolve()
          })

          zipfile.on('error', (zipErr) => {
            this.logger.error(`[ZIP] yauzl error: ${zipErr.message}`)
            reject(new BadRequestException('ZIP处理出错：' + zipErr.message))
          })
        })
      })
    } catch (e: any) {
      // Clean up
      try { fs.unlinkSync(file.path) } catch {}
      try { fs.rmSync(extractDir, { recursive: true }) } catch {}
      throw e
    }

    // No valid files found
    if (entries.length === 0) {
      try { fs.unlinkSync(file.path) } catch {}
      try { fs.rmSync(extractDir, { recursive: true }) } catch {}
      throw new BadRequestException('ZIP中未找到支持的文档文件（PDF/DOCX/TXT/MD/XLSX/CSV）')
    }

    if (DocumentVersionWriteCutover.isEnabled()) {
      if (!this.documentVersionWriteCutover) throw new ConflictException('版本化 ZIP capability 未装配')
      const archive = await this.documentVersionWriteCutover.acceptArchive({
        knowledgeBaseId: kbId,
        actorId: userId,
        incomingPath: file.path,
        fileName: normalizeFileName(file.originalname),
        fileType: 'zip',
      })
      const members: Array<{
        position: number
        normalizedName: string
        sourceHash: string
        status: 'accepted' | 'duplicate' | 'failed'
        documentId?: number
        versionRef?: string
        errorCode?: string
      }> = []
      const docs: AcceptedWriteCommand['document'][] = []
      for (const entry of entries) {
        const position = entry.position
        const safePath = path.join(extractDir, entry.name)
        try {
          const safeDir = path.dirname(safePath)
          if (!fs.existsSync(safeDir)) fs.mkdirSync(safeDir, { recursive: true })
          fs.writeFileSync(safePath, entry.data, { flag: 'wx' })
          const accepted = await this.documentVersionWriteCutover.accept({
            entryKind: 'zip_member', knowledgeBaseId: kbId, actorId: userId,
            incomingPath: safePath, fileName: entry.name,
            fileType: path.extname(entry.name).slice(1).toLowerCase() || 'unknown',
            archiveCommandRef: archive.commandRef,
            archiveMemberPosition: position,
            normalizedName: entry.name,
          })
          const completed = await this.documentVersionWriteCutover.compile(accepted.commandRef)
          if (completed.status !== 'ready' || !completed.document) throw new ConflictException('版本化 ZIP member 候选未完成')
          docs.push({ ...completed.document, chunkStatus: 0, totalChunks: 0 })
          members.push({
            position, normalizedName: entry.name,
            sourceHash: completed.sourceHash,
            status: accepted.duplicate ? 'duplicate' : 'accepted',
            documentId: completed.documentId,
            versionRef: completed.versionRef,
          })
        } catch (error: any) {
          members.push({
            position,
            normalizedName: entry.name,
            sourceHash: '',
            status: 'failed',
            errorCode: error instanceof ConflictException && error.message === 'idempotency_conflict' ? 'idempotency_conflict' : 'member_accept_failed',
          })
        }
      }
      await this.documentVersionWriteCutover.finalizeArchive(archive.commandRef)
      try { fs.unlinkSync(file.path) } catch {}
      const conflicts = members.length > 0 && members.every(member => member.status === 'failed' && member.errorCode === 'idempotency_conflict')
      if (conflicts) throw new ConflictException({ total: docs.length, docs, members })
      return { total: docs.length, docs, members }
    }

    // Write files to disk and create DB records
    const docs: any[] = []
    for (const entry of entries) {
      const safePath = path.join(extractDir, entry.name)
      const safeDir = path.dirname(safePath)

      if (!fs.existsSync(safeDir)) fs.mkdirSync(safeDir, { recursive: true })

      try {
        fs.writeFileSync(safePath, entry.data)
      } catch (e) {
        this.logger.warn(`[ZIP] Failed to write file to disk: ${entry.name}`)
        continue
      }

      const fileHash = crypto.createHash('sha256').update(fs.readFileSync(safePath)).digest('hex')
      this.logger.log(`[ZIP WRITE] fileName: ${entry.name} len: ${entry.name.length}`)
      this.logger.log(`[ZIP WRITE] filePath: ${safePath} len: ${safePath.length}`)
      this.logger.log(`[ZIP WRITE] fileHash: ${fileHash} len: ${fileHash.length}`)

      const doc = await this.prisma.knowledgeDocument.create({
        data: {
          knowledgeBaseId: kbId,
          fileName: entry.name,
          fileType: path.extname(entry.name).slice(1).toLowerCase(),
          fileSizeBytes: Number(entry.size),
          filePath: safePath,
          fileHash: fileHash,
          uploadedById: userId,
        },
      })
      docs.push(doc)
    }

    // Clean up ZIP file
    try { fs.unlinkSync(file.path) } catch {}

    const jobs = await Promise.all(docs.map(doc => this.enqueueDocumentProcessing({
      documentId: doc.id, requestedById: userId, strategy: 'automatic',
    })))

    return { total: docs.length, docs, jobs, message: `已受理 ${docs.length} 个文件，正在后台解析、校验并生成向量` }
  }

  async deleteDocument(docId: number) {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) throw new NotFoundException('文档不存在')
    await this.assertVersionedRootsAreNotDeleted([docId])
    await this.prisma.knowledgeDocument.delete({ where: { id: docId } })
    try { fs.unlinkSync(doc.filePath) } catch {}
    return { message: '文档已删除' }
  }

  async batchDeleteDocuments(kbId: number, docIds: number[]) {
    const docs = await this.prisma.knowledgeDocument.findMany({
      where: { id: { in: docIds }, knowledgeBaseId: kbId },
    })

    if (docs.length === 0) throw new NotFoundException('未找到可删除的文档')
    await this.assertVersionedRootsAreNotDeleted(docs.map(doc => doc.id))

    const deletedIds = docs.map(d => d.id)

    // Chunks are cascade-deleted by Prisma (onDelete: Cascade)
    await this.prisma.knowledgeDocument.deleteMany({
      where: { id: { in: deletedIds }, knowledgeBaseId: kbId },
    })

    // Remove source files only after the database accepted the deletion.
    for (const doc of docs) {
      try { fs.unlinkSync(doc.filePath) } catch (e) {
        this.logger.warn(`batchDelete: file not found on disk, skipping: ${doc.filePath}`)
      }
    }

    // Recalculate KB totals
    await this.syncKbAfterDelete(kbId)

    return { deleted: deletedIds.length, message: `成功删除 ${deletedIds.length} 个文档` }
  }

  private async syncKbAfterDelete(kbId: number) {
    const chunkAgg = await this.prisma.knowledgeChunk.aggregate({
      where: { document: { knowledgeBaseId: kbId } },
      _count: true,
    })
    const docCount = await this.prisma.knowledgeDocument.count({
      where: { knowledgeBaseId: kbId },
    })

    await this.prisma.knowledgeBase.update({
      where: { id: kbId },
      data: {
        totalChunks: chunkAgg._count,
        parseStatus: chunkAgg._count > 0 ? 2 : 0,
      },
    })
  }

  private async assertVersionedRootsAreNotDeleted(documentIds: number[]): Promise<void> {
    if (!DocumentVersionWriteCutover.isEnabled() || documentIds.length === 0) return
    const [reservation, version] = await Promise.all([
      this.prisma.documentVersionSourceReservation.findFirst({
        where: { documentId: { in: documentIds } },
        select: { documentId: true },
      }),
      this.prisma.knowledgeDocumentVersion.findFirst({
        where: { documentId: { in: documentIds } },
        select: { documentId: true },
      }),
    ])
    if (reservation || version) throw new ConflictException('versioned_document_delete_not_supported')
  }
  async embedKnowledgeBase(kbId: number) {
    return this.embedder.embedKnowledgeBase(kbId)
  }

  async parseKnowledgeBase(kbId: number) {
    const documents = await this.prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId: kbId, chunkStatus: 0 },
      select: { id: true },
    })
    let parsed = 0
    let failed = 0
    for (const document of documents) {
      try {
        const result = await this.documentImport.run(document.id, 'standard')
        if (result.chunkStatus === 2) parsed++
        else failed++
      } catch {
        failed++
      }
    }
    const totalChunks = await this.prisma.knowledgeChunk.count({
      where: { document: { knowledgeBaseId: kbId } },
    })
    return { parsed, failed, totalChunks }
  }

  /** 根据年级排序(低→高)+名称自动重算 sortOrder */
  async reorderKnowledgeBases() {
    const kbs = await this.prisma.knowledgeBase.findMany({
      include: { grade: true, subject: true },
    })
    kbs.sort((a, b) => {
      const gA = a.grade?.sortOrder ?? 999
      const gB = b.grade?.sortOrder ?? 999
      if (gA !== gB) return gA - gB
      return (a.subject?.name || '').localeCompare(b.subject?.name || '', 'zh-CN') || a.name.localeCompare(b.name, 'zh-CN')
    })
    for (let i = 0; i < kbs.length; i++) {
      const newOrder = i + 1
      if (kbs[i].sortOrder !== newOrder) {
        await this.prisma.knowledgeBase.update({ where: { id: kbs[i].id }, data: { sortOrder: newOrder } })
      }
    }
    this.logger.log(`[reorder] KnowledgeBase ${kbs.length} 条排序完成`)
  }

  /** 公开的重排序入口——给 controller 调用 */
  async reorder() {
    await this.reorderKnowledgeBases()
    return { message: '排序完成' }
  }

  // ─── 单文档操作 ───


  // ═══ 预览上传（解析不入库） ═══

  /** 临时预览存储 token → { filePath, blocks, previewText, kbId } */
  private previewTokens = new Map<string, { filePath: string; blocks: any[]; previewText: string; kbId: number; realName: string }>()

  /**
   * 上传文件 → 解析 → 返回预览结果（不入库）
   * 返回完整原始文本内容供用户查阅，不过滤。
   */
  async previewUpload(kbId: number, file: Express.Multer.File, userId: number) {
    const realName = normalizeFileName(file.originalname)
    const ext = realName.split('.').pop()?.toLowerCase() || 'unknown'
    this.logger.log(`[PreviewUpload] ${realName}`)

    const SUPPORTED = new Set(['pdf', 'docx', 'doc', 'txt', 'md', 'xlsx', 'xls', 'csv'])
    if (!SUPPORTED.has(ext)) {
      return { previewable: false, fileName: realName, fileType: ext, message: '该文件类型不支持内容预览' }
    }

    const filePath = file.path
    if (!fs.existsSync(filePath)) {
      return { previewable: false, fileName: realName, fileType: ext, message: '文件不存在' }
    }

    // ★ 预览解析：取全部内容，不过滤（入库时才过滤）
    // 多路独立解析，选内容最多的那个
    let parseResult: any = null
    let parserUsed = ''
    const parseCandidates: Array<{ result: any; parser: string }> = []

    // 尝试 pdf-parse（仅 PDF）
    if (ext === 'pdf') {
      try {
        const pdfR = await (this.parser as any).parsePdf(filePath)
        if (pdfR && pdfR.fullText && pdfR.fullText.length > 100) {
          parseCandidates.push({ result: pdfR, parser: 'pdf-parse' })
          this.logger.log(`[PreviewUpload] pdf-parse: ${pdfR.fullText.length} chars`)
        }
      } catch {}
    }

    // 尝试 pdfjs（仅 PDF）
    if (ext === 'pdf') {
      try {
        const pdfjsLib = require('pdfjs-dist')
        pdfjsLib.GlobalWorkerOptions.workerSrc = undefined
        const doc = await pdfjsLib.getDocument({ data: fs.readFileSync(filePath).buffer || fs.readFileSync(filePath) }).promise
        const pageCount = doc.numPages || 0
        const contents: any[] = []
        const pageTexts: string[] = []
        for (let i = 1; i <= pageCount; i++) {
          const page = await doc.getPage(i)
          const tc = await page.getTextContent()
          const pageText = tc.items.map((item: any) => item.str).join(' ').trim()
          pageTexts.push(pageText)
          contents.push({ type: 'PAGE', pageNumber: i, sectionIndex: i - 1, content: pageText,
            metadata: { pageNum: i, totalPages: pageCount, source: 'pdfjs-dist' } })
        }
        doc.destroy()
        const fullText = pageTexts.join('\n').trim()
        if (fullText.length > 100) {
          parseCandidates.push({ result: { fullText, contents, pageCount, formatInfo: { parserVersion: 'pdfjs-dist', pageCount } }, parser: 'pdfjs-dist' })
          this.logger.log(`[PreviewUpload] pdfjs: ${fullText.length} chars`)
        }
      } catch {}
    }

    // 尝试 docx 解析（mammoth）
    if (ext === 'docx') {
      try {
        const mammoth = require('mammoth') as any
        const result = await mammoth.extractRawText({ path: filePath })
        const fullText = (result.value || '').trim()
        if (fullText.length > 0) {
          parseCandidates.push({ result: { fullText, contents: [{ type: 'TEXT', content: fullText }], pageCount: 1 }, parser: 'mammoth' })
          this.logger.log(`[PreviewUpload] mammoth: ${fullText.length} chars`)
        }
      } catch (e: any) {
        this.logger.warn(`[PreviewUpload] mammoth error: ${e.message}`)
      }
    }

    // 尝试 txt / md 解析
    if (ext === 'txt' || ext === 'md') {
      try {
        const fullText = fs.readFileSync(filePath, 'utf8').trim()
        if (fullText.length > 0) {
          parseCandidates.push({ result: { fullText, contents: [{ type: 'TEXT', content: fullText }], pageCount: 1 }, parser: 'txt' })
          this.logger.log(`[PreviewUpload] txt: ${fullText.length} chars`)
        }
      } catch (e: any) {
        this.logger.warn(`[PreviewUpload] txt error: ${e.message}`)
      }
    }

    // 尝试 xlsx / xls / csv 解析
    if (['xlsx', 'xls', 'csv'].includes(ext)) {
      try {
        const XLSX = require('xlsx')
        const workbook = XLSX.readFile(filePath, { type: 'file' })
        const texts: string[] = []
        for (const sheetName of workbook.SheetNames) {
          const sheet = workbook.Sheets[sheetName]
          const csv = XLSX.utils.sheet_to_csv(sheet)
          if (csv.trim()) texts.push(`=== ${sheetName} ===\n${csv}`)
        }
        const fullText = texts.join('\n').trim()
        if (fullText.length > 0) {
          parseCandidates.push({ result: { fullText, contents: [{ type: 'TABLE', content: fullText }], pageCount: 1 }, parser: 'xlsx' })
          this.logger.log(`[PreviewUpload] xlsx: ${fullText.length} chars`)
        }
      } catch (e: any) {
        this.logger.warn(`[PreviewUpload] xlsx error: ${e.message}`)
      }
    }

    // 选文本最多的
    if (parseCandidates.length === 0) {
      const label = ext === 'pdf' ? 'PDF' : ext.toUpperCase()
      return { previewable: false, fileName: realName, fileType: ext, message: `无法从该${label}提取有效文本内容，文件可能已损坏。请检查文件后重试。` }
    }
    parseCandidates.sort((a, b) => b.result.fullText.length - a.result.fullText.length)
    parseResult = parseCandidates[0].result
    parserUsed = parseCandidates[0].parser
    this.logger.log(`[PreviewUpload] selected ${parserUsed}: ${parseResult.fullText.length} chars`)

    if (!parseResult || !parseResult.fullText || parseResult.fullText.trim().length < 100) {
      const len = parseResult?.fullText?.length || 0
      return { previewable: false, fileName: realName, fileType: ext, message: `无法从该${ext.toUpperCase()}提取有效文本内容（仅${len}字符），文件可能已损坏。` }
    }

    // 执行清洗 + 结构标准化（与正式解析一致）
    const docType = (this.parser as any).inferDocumentType(realName)
    try {
      (this.parser as any).cleanParseResult(parseResult, docType)
    } catch (e: any) {
      this.logger.warn(`[PreviewUpload] cleanParseResult error: ${e.message}`)
    }

    // BlockifyService 做分类统计（同时用于后续入库）
    const blocks = await this.blockifyService.blockify(parseResult, {
      docType, fileName: realName, parser: parserUsed, parseVersion: 'v5', pageCount: parseResult.pageCount,
    })
    const fullPreviewText = parseResult.fullText || ''

    // 生成 token 并存储
    const previewToken = 'pv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8)
    this.previewTokens.set(previewToken, { filePath, blocks, previewText: fullPreviewText, kbId, realName })

    const blockTypes: Record<string, number> = {}
    blocks.forEach(b => { blockTypes[b.blockType] = (blockTypes[b.blockType] || 0) + 1 })
    const totalBlocks = blocks.length
    const previewVisible = blocks.filter(b => b.isPreviewVisible).length
    const ragEligible = blocks.filter(b => b.isRagEligible).length

    this.logger.log(`[PreviewUpload] OK: ${realName} => ${fullPreviewText.length} chars, ${totalBlocks} blocks, parser=${parserUsed}`)

    return {
      previewToken,
      fileName: realName,
      fileType: ext,
      previewable: true,
      fullPreviewText: fullPreviewText,
      totalBlocks,
      previewVisible,
      ragEligible,
      blockTypes,
      previewText: fullPreviewText,
      blocks: blocks.slice(0, 50).map(b => ({
        blockIndex: b.blockIndex,
        blockType: b.blockType,
        content: b.content.substring(0, 200),
        normalizedContent: b.normalizedContent.substring(0, 200),
        isPreviewVisible: b.isPreviewVisible,
        isRagEligible: b.isRagEligible,
        qualityLevel: b.qualityLevel,
      })),
    }
  }

  /**
   * 确认上传 → 写入数据库
   */
  async confirmUpload(kbId: number, previewToken: string, fileName?: string, actorId?: number) {
    const stored = this.previewTokens.get(previewToken)
    if (!stored) throw new BadRequestException('预览信息已过期或无效，请重新上传')

    const realName = fileName || stored.realName
    const ext = realName.split('.').pop()?.toLowerCase() || 'unknown'
    if (DocumentVersionWriteCutover.isEnabled()) {
      if (!this.documentVersionWriteCutover || !Number.isSafeInteger(actorId) || actorId! < 1) throw new ConflictException('版本化确认 capability 未装配')
      if (stored.kbId !== kbId) throw new BadRequestException('预览不属于当前知识库')
      const accepted = await this.documentVersionWriteCutover.accept({
        entryKind: 'confirm', knowledgeBaseId: kbId, actorId: actorId!,
        incomingPath: stored.filePath, fileName: realName, fileType: ext,
        previewReceipt: previewToken,
      })
      const completed = await this.documentVersionWriteCutover.compile(accepted.commandRef)
      if (completed.status !== 'ready' || !completed.versionRef || !completed.document) throw new ConflictException('版本化确认候选未完成')
      this.previewTokens.delete(previewToken)
      return {
        message: '文档已保存并解析完成', documentId: completed.documentId, fileName: realName,
        totalChunks: completed.document.totalChunks, totalBlocks: 0, chunkStatus: completed.document.chunkStatus,
        qualityStatus: 0, embedStatus: 0, embedCreated: 0,
      }
    }

    // 计算文件哈希
    const fileBuffer = fs.readFileSync(stored.filePath)
    const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex')

    // 检查重复
    const existing = await this.prisma.knowledgeDocument.findFirst({
      where: { knowledgeBaseId: kbId, fileHash },
    })
    if (existing) {
      // 清理临时文件
      try { fs.unlinkSync(stored.filePath) } catch {}
      this.previewTokens.delete(previewToken)
      throw new BadRequestException('该文件已在知识库中，请勿重复上传')
    }

    // 移动文件到正式目录
    const uploadDir = path.join(__dirname, '../../uploads')
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true })
    const newFileName = Date.now() + '-' + Math.round(Math.random() * 1E9) + '.' + ext
    const newFilePath = path.join(uploadDir, newFileName)
    fs.copyFileSync(stored.filePath, newFilePath)

    // 创建 DB 记录
    const doc = await this.prisma.knowledgeDocument.create({
      data: {
        knowledgeBaseId: kbId,
        fileName: realName,
        fileType: ext,
        fileSizeBytes: fileBuffer.length,
        filePath: newFilePath,
        fileHash,
        uploadedById: 1, // 使用默认管理员
      },
    })

    const job = await this.enqueueDocumentProcessing({
      documentId: doc.id,
      requestedById: actorId || doc.uploadedById,
      strategy: 'automatic',
    })

    // 清理临时资源
    try { fs.unlinkSync(stored.filePath) } catch {}
    this.previewTokens.delete(previewToken)
    this.logger.log(`[ConfirmUpload] queued doc ${doc.id}: ${realName} (${job.jobRef})`)

    return {
      message: '文档已保存，正在后台解析、校验并生成向量',
      documentId: doc.id,
      fileName: realName,
      totalChunks: 0,
      totalBlocks: 0,
      chunkStatus: 0,
      qualityStatus: 0,
      job,
    }
  }

  private async enqueueDocumentProcessing(input: { documentId: number; requestedById: number; strategy: 'automatic' | 'ocr' | 'reembed' }) {
    if (!this.documentProcessing) throw new ConflictException('教材后台处理 capability 未装配')
    return this.documentProcessing.enqueue(input)
  }

  /** 重新解析单个文档 */
  async reparseDocument(docId: number) {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) throw new NotFoundException('文档不存在')

    const result = await this.documentImport.run(docId, 'standard')
    return { message: '重新解析完成', documentId: docId, chunkStatus: result.chunkStatus, totalChunks: result.totalChunks, failureReason: result.failureReason, qualityStatus: result.qualityStatus }
  }

  /** ★ 批量重新解析知识库下所有已完成文档 */
  async reparseAll(kbId: number) {
    const docs = await this.prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId: kbId, chunkStatus: 2 },
      select: { id: true, fileName: true },
    })
    if (docs.length === 0) return { message: '没有需要重新解析的文档', total: 0, success: 0, failed: 0 }

    let success = 0, failed = 0
    for (const doc of docs) {
      try {
        await this.documentImport.run(doc.id, 'standard')
        success++
        this.logger.log(`[ReparseAll] ✅ ${doc.fileName} (${doc.id})`)
      } catch (e: any) {
        failed++
        this.logger.error(`[ReparseAll] ❌ ${doc.fileName} (${doc.id}): ${e.message}`)
      }
    }

    return {
      message: `批量重新解析完成: ${success} 成功, ${failed} 失败`,
      total: docs.length,
      success,
      failed,
    }
  }

  /** 重新生成单个文档的 embedding */
  async reembedDocument(docId: number) {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) throw new NotFoundException('文档不存在')

    const result = await this.embedder.embedDocument(docId)
    return { message: '重新生成 embedding 完成', documentId: docId, totalEmbeddings: result.created }
  }

  /** OCR 重新解析 — 针对扫描件PDF */
  async ocrDocument(docId: number) {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) throw new NotFoundException('文档不存在')

    let result
    try {
      result = await this.documentImport.run(docId, 'ocr')
    } catch (error: any) {
      throw new BadRequestException(error.message || 'OCR处理失败')
    }
    return {
      message: 'OCR处理完成',
      documentId: docId,
      pagesProcessed: result.pagesProcessed || 0,
      textLength: result.textLength || 0,
      chunksCreated: result.totalChunks,
    }
  }

  /** 替换文档文件（上传新版本） */
  async replaceDocument(docId: number, newFile: Express.Multer.File) {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) throw new NotFoundException('文档不存在')

    // 保存新文件
    const oldPath = doc.filePath
    const newPath = newFile.path

    // 计算新文件哈希
    const fileBuffer = fs.readFileSync(newPath)
    const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex')

    // 更新数据库
    await this.prisma.knowledgeDocument.update({
      where: { id: docId },
      data: {
        filePath: newPath,
        fileHash,
        fileSizeBytes: newFile.size,
        fileType: newFile.originalname.split('.').pop()?.toLowerCase() || doc.fileType,
        fileName: newFile.originalname,
        chunkStatus: 0,
        totalChunks: 0,
        failureReason: null,
        qualityStatus: 0,
        qualityCheckedAt: null,
      },
    })

    // 清除旧数据
    await this.prisma.knowledgeChunk.deleteMany({ where: { documentId: docId } })
    await this.prisma.documentBlock.deleteMany({ where: { documentId: docId } })
    await this.prisma.documentOutline.deleteMany({ where: { documentId: docId } })

    // 删除旧文件
    try { if (oldPath !== newPath) fs.unlinkSync(oldPath) } catch {}

    // 替换后仍从统一导入入口恢复解析产物。
    const updated = await this.documentImport.run(docId, 'standard')
    return {
      message: '文件替换完成，已触发重新解析',
      documentId: docId,
      fileName: newFile.originalname,
      chunkStatus: updated.chunkStatus,
      failureReason: updated.failureReason,
    }
  }

  /** 重新生成单个文档的结构化大纲 */
  async reoutlineDocument(docId: number) {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) throw new NotFoundException('文档不存在')

    const pageContents = await this.prisma.documentContent.findMany({
      where: { documentId: docId, pageNumber: { not: null } },
      orderBy: { sortOrder: 'asc' },
      select: { pageNumber: true, content: true, metadata: true },
    })

    // 读取全文
    if (!fs.existsSync(doc.filePath)) {
      throw new BadRequestException('文件不存在，无法重新生成大纲')
    }
    let rawText = ''
    if (doc.fileType === 'pdf') {
      const pdfParse = require('pdf-parse') as any
      const buf = fs.readFileSync(doc.filePath)
      const result = await pdfParse(buf)
      rawText = result.text || ''
    } else if (doc.fileType === 'docx') {
      const mammoth = require('mammoth') as any
      const result = await mammoth.extractRawText({ path: doc.filePath })
      rawText = result.value
    }
    if (!rawText || rawText.trim().length < 500) {
      return { message: '文本不足，无法生成大纲', documentId: docId, outlineCount: 0 }
    }

    const entries = pageContents.length > 0
      ? this.outlineService.extractOutlineFromPages(pageContents.map(page => ({
          pageNumber: page.pageNumber,
          pageType: (page.metadata as any)?.pageType,
          content: page.content,
        })))
      : this.outlineService.extractOutline(rawText)
    if (entries.length >= 3) {
      await this.outlineService.saveOutline(docId, entries)
    }
    return { message: entries.length >= 3 ? '大纲生成完成' : '章节数不足', documentId: docId, outlineCount: entries.length }
  }

  async getDocumentFile(docId: number, actorId?: number, activeRole?: string) {
    const document = await this.prisma.knowledgeDocument.findUnique({
      where: { id: docId },
      select: { id: true, fileName: true, fileType: true, filePath: true, fileHash: true, currentReadyVersionId: true },
    })
    if (!document) throw new NotFoundException('文档不存在')
    if (!Number.isSafeInteger(actorId) || (actorId as number) < 1 || !this.documentVersionReader || typeof activeRole !== 'string' || !activeRole) {
      throw new ForbiddenException('无权读取该知识库的文档版本')
    }
    await this.documentVersionReader.authorizeDocument(document.id, `user:${actorId}`, activeRole)
    if (document.currentReadyVersionId || DocumentVersionWriteCutover.isEnabled()) {
      const [reservation, version] = await Promise.all([
        this.prisma.documentVersionSourceReservation.findUnique({
          where: { documentId: document.id },
          select: { id: true },
        }),
        this.prisma.knowledgeDocumentVersion.findFirst({
          where: { documentId: document.id },
          select: { id: true },
        }),
      ])
      if (reservation || version) {
        if (!document.currentReadyVersionId || !this.documentVersionSourceStorage) {
          throw new ConflictException('versioned_document_file_not_ready')
        }
        try {
          const opened = await this.documentVersionSourceStorage.openImmutableRead(document.filePath)
          return { fileName: document.fileName, fileType: document.fileType, stream: opened.stream }
        } catch {
          throw new ConflictException('versioned_document_file_not_ready')
        }
      }
    }
    return document
  }

  async getDocumentPage(docId: number, page: number, versionRef: string | undefined, actorId: number, activeRole: string) {
    if (!Number.isSafeInteger(page) || page < 1) throw new BadRequestException('教材物理页码不合法')
    if (!Number.isSafeInteger(actorId) || actorId < 1 || !activeRole || !this.documentVersionReader) {
      throw new ForbiddenException('无权读取该知识库的文档版本')
    }
    await this.documentVersionReader.authorizeDocument(docId, `user:${actorId}`, activeRole)

    const document = await this.prisma.knowledgeDocument.findUnique({
      where: { id: docId },
      select: { currentReadyVersionId: true, totalPages: true },
    })
    if (!document?.currentReadyVersionId || !this.documentVersionSourceStorage) {
      throw new ConflictException('versioned_document_file_not_ready')
    }
    const version = await this.prisma.knowledgeDocumentVersion.findFirst({
      where: { id: document.currentReadyVersionId, documentId: docId, status: 'ready' },
      select: { versionRef: true, sourceFileType: true, source: { select: { storageObjectRef: true } } },
    })
    if (!version?.source) throw new ConflictException('versioned_document_file_not_ready')
    if (versionRef !== undefined && versionRef !== version.versionRef) {
      throw new ConflictException('教材版本已更新，请重新打开目录')
    }
    if (!['pdf', 'application/pdf'].includes(version.sourceFileType.toLowerCase())) {
      throw new BadRequestException('仅支持查看 PDF 原页')
    }
    if (page > document.totalPages) throw new NotFoundException('教材原页不存在')

    const { trustedPath } = await this.documentVersionSourceStorage.resolveImmutablePath(version.source.storageObjectRef)
      .catch(() => { throw new ConflictException('versioned_document_file_not_ready') })
    const pageArgument = String(page)
    try {
      const { stdout } = await renderPdfPage('pdftoppm', [
        '-f', pageArgument, '-l', pageArgument, '-scale-to', '1800', '-singlefile', '-png', trustedPath,
      ], { encoding: 'buffer', timeout: 10000, maxBuffer: 12 * 1024 * 1024 })
      if (!stdout.subarray(0, pngSignature.length).equals(pngSignature)) throw new Error('INVALID_PAGE_IMAGE')
      return { page, versionRef: version.versionRef, png: stdout }
    } catch {
      throw new ServiceUnavailableException('教材原页暂时无法生成，请稍后重试')
    }
  }

  /** 获取文档解析后的文本内容（用于预览） */
  async getDocumentContent(docId: number, format?: string, actorId?: number, activeRole?: string) {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId },
      select: { id: true, fileName: true, fileType: true, chunkStatus: true, totalChunks: true, failureReason: true, currentReadyVersionId: true },
    })
    if (!doc) throw new NotFoundException('文档不存在')

    // A versioned document must never fall through to legacy tables: the
    // latter can contain an older generation with different textbook pages.
    // Read the root's current ready generation only, and surface an integrity
    // failure instead of presenting stale content as the active textbook.
    if (doc.currentReadyVersionId) {
      const version = await this.prisma.knowledgeDocumentVersion.findFirst({
        where: { id: doc.currentReadyVersionId, documentId: doc.id, status: 'ready' },
        select: { id: true, versionRef: true, artifactManifest: true },
      })
      if (!version) throw new ConflictException('versioned_document_content_not_ready')
      if (!Number.isSafeInteger(actorId) || (actorId as number) < 1 || !this.documentVersionReader || typeof activeRole !== 'string' || !activeRole) {
        throw new ForbiddenException('无权读取该知识库的文档版本')
      }
      await this.documentVersionReader.authorizeDocument(doc.id, `user:${actorId}`, activeRole)
      const manifest = version.artifactManifest as Record<string, any> | null
      const structuredTextbook = manifest?.structuredTextbook?.schemaVersion === 'xiangyang.structured-textbook-rag/v3'
        ? manifest.structuredTextbook : undefined

      const [blocks, contents, actualChunkCount] = await Promise.all([
        this.prisma.documentVersionBlock.findMany({
          where: { documentVersionId: version.id },
          orderBy: { blockIndex: 'asc' },
          take: 5000,
        }),
        this.prisma.documentVersionContent.findMany({
          where: { documentVersionId: version.id },
          orderBy: { sortOrder: 'asc' },
          take: 5000,
          select: { contentRef: true, contentType: true, pageNumber: true, sheetName: true, rowIndex: true, title: true, content: true, charCount: true, metadata: true, sortOrder: true },
        }),
        this.prisma.documentVersionChunk.count({ where: { documentVersionId: version.id } }),
      ])
      const fileInfo = {
        id: doc.id, fileName: doc.fileName, fileType: doc.fileType,
        chunkStatus: doc.chunkStatus, failureReason: doc.failureReason,
        versionRef: version.versionRef,
      }
      let textbookSourceText: string | undefined
      if (structuredTextbook) {
        const pages = new Map<number, string>()
        for (const row of contents) {
          if (['PAGE', 'TEXTBOOK_SOURCE_PAGE'].includes(row.contentType) && (row.metadata as any)?.sourceOnly === true && row.pageNumber) {
            pages.set(row.pageNumber, (pages.get(row.pageNumber) || '') + row.content)
          }
        }
        if (!pages.size) throw new ConflictException('structured_textbook_source_pages_missing')
        textbookSourceText = [...pages.entries()].sort(([left], [right]) => left - right).map(([page, text]) => `[第${page}页]\n${text}`).join('\n\n')
      }
      if (blocks.length > 0) {
        const previewText = this.blockifyService.generatePreviewText(blocks as any)
        const rawText = blocks.map(block => block.content).join('\n')
        return {
          source: 'version_blocks',
          ...(structuredTextbook ? { structuredTextbook } : {}),
          totalBlocks: blocks.length,
          totalRows: contents.length,
          totalChunks: actualChunkCount,
          fileInfo,
          blocks: blocks.map(block => ({
            blockRef: block.blockRef,
            blockIndex: block.blockIndex,
            blockType: block.blockType,
            content: block.content,
            normalizedContent: block.normalizedContent,
            isPreviewVisible: block.isPreviewVisible,
            isRagEligible: block.isRagEligible,
            qualityLevel: block.qualityLevel,
            issueReasons: block.issueReasons,
            stats: block.stats,
            source: block.source,
          })),
          // The reader keeps its existing fast preview blocks, but the same
          // authorized response must also expose the version-private source
          // pages, pending knowledge points and immutable question cards.
          // Without this, a ready generation is only partially auditable.
          contents,
          plainText: textbookSourceText ?? rawText,
          previewText,
        }
      }

      if (contents.length > 0) {
        const rawText = contents.map(content => {
          const prefix = content.sheetName ? `[${content.sheetName}#${content.rowIndex}] ` : content.pageNumber ? `[第${content.pageNumber}页] ` : content.title ? `[${content.title}] ` : ''
          return prefix + content.content
        }).join('\n')
        return {
          source: 'version_document_content',
          ...(structuredTextbook ? { structuredTextbook } : {}),
          totalRows: contents.length,
          totalChunks: actualChunkCount,
          fileInfo,
          contents,
          plainText: textbookSourceText ?? rawText,
          previewText: this.parser.generatePreviewFromContents(contents as any, doc.fileName),
        }
      }

      const chunks = await this.prisma.documentVersionChunk.findMany({
        where: { documentVersionId: version.id },
        orderBy: { chunkIndex: 'asc' },
        select: { chunkIndex: true, content: true },
        take: 5000,
      })
      if (chunks.length > 0) {
        const rawText = chunks.map(chunk => chunk.content).join('\n\n---\n\n')
        return {
          source: 'version_chunks',
          totalChunks: chunks.length,
          fileInfo,
          contents: chunks.map(chunk => ({ content: chunk.content, sectionIndex: chunk.chunkIndex })),
          plainText: rawText,
          previewText: rawText,
        }
      }
      throw new ConflictException('versioned_document_content_not_ready')
    }

    // ★ 实际 KnowledgeChunk 数量（用于前端"Chunk:"显示，不与 DocumentContent 行数混淆）
    const actualChunkCount = await this.prisma.knowledgeChunk.count({ where: { documentId: docId } })

    // ★ Try DocumentBlocks first (NEW standardized pipeline)
    const blocks = await this.prisma.documentBlock.findMany({
      where: { documentId: docId },
      orderBy: { blockIndex: 'asc' },
      take: 1000,
    })

    if (blocks.length > 0) {
      const previewText = this.blockifyService.generatePreviewText(
        blocks as any
      )
      const rawText = blocks.map(b => b.content).join('\n')

      return {
        source: 'blocks',
        totalBlocks: blocks.length,
        totalChunks: actualChunkCount,
        fileInfo: { id: doc.id, fileName: doc.fileName, fileType: doc.fileType, chunkStatus: doc.chunkStatus, failureReason: doc.failureReason },
        blocks: blocks.map(b => ({
          blockIndex: b.blockIndex,
          blockType: b.blockType,
          content: b.content,
          normalizedContent: b.normalizedContent,
          isPreviewVisible: b.isPreviewVisible,
          isRagEligible: b.isRagEligible,
          qualityLevel: b.qualityLevel,
        })),
        plainText: rawText,
        previewText,
      }
    }

    // Try DocumentContent first (structured parse output)
    const contents = await this.prisma.documentContent.findMany({
      where: { documentId: docId },
      orderBy: { sortOrder: 'asc' },
      take: 500,
      select: { contentType: true, pageNumber: true, sheetName: true, rowIndex: true, title: true, content: true, charCount: true, metadata: true, sortOrder: true },
    })

    if (contents.length > 0) {
      // 原始文本：全量内容串联（含封面/版权/目录/噪音）
      const rawText = contents.map(c => {
        const prefix = c.sheetName ? `[${c.sheetName}#${c.rowIndex}] ` : c.pageNumber ? `[第${c.pageNumber}页] ` : c.title ? `[${c.title}] ` : ''
        return prefix + c.content
      }).join('\n')

      // ★ 标准化预览文本：过滤噪音，结构化重组
      // 通过 parser 的公开方法生成，保证逻辑与解析管道一致
      const previewText = this.parser.generatePreviewFromContents(
        contents as Array<{
          content: string
          metadata?: Record<string, any> | null
          contentType?: string
          sortOrder?: number
        }>,
        doc.fileName,
      )

      return {
        source: 'document_content',
        totalRows: contents.length,
        totalChunks: actualChunkCount,
        fileInfo: { id: doc.id, fileName: doc.fileName, fileType: doc.fileType, chunkStatus: doc.chunkStatus, failureReason: doc.failureReason },
        contents,
        plainText: rawText,     // 原始文本（全量，含封面/版权/噪音）
        previewText,            // ★ 新增：标准化预览文本（过滤+结构化）
      }
    }

    // Fallback: get chunks
    const chunks = await this.prisma.knowledgeChunk.findMany({
      where: { documentId: docId },
      orderBy: { chunkIndex: 'asc' },
      select: { chunkIndex: true, content: true },
      take: 100,
    })

    if (chunks.length > 0) {
      const rawText = chunks.map(c => c.content).join('\n\n---\n\n')
      return {
        source: 'chunks',
        totalChunks: chunks.length,
        fileInfo: { id: doc.id, fileName: doc.fileName, fileType: doc.fileType, chunkStatus: doc.chunkStatus, failureReason: doc.failureReason },
        contents: chunks.map(c => ({ content: c.content, sectionIndex: c.chunkIndex })),
        plainText: rawText,
        previewText: rawText,   // chunk fallback 时 previewText 与 plainText 一致
      }
    }

    // No parsed content
    return {
      source: 'none',
      totalChunks: 0,
      fileInfo: { id: doc.id, fileName: doc.fileName, fileType: doc.fileType, chunkStatus: doc.chunkStatus, failureReason: doc.failureReason },
      contents: [],
      plainText: '',
      previewText: '',          // ★ 新增
      message: doc.chunkStatus === 3 ? `解析失败: ${doc.failureReason || '未知原因'}` : '暂无可预览的解析内容',
    }
  }

  /** 保存编辑后的解析文本 — 更新 chunks + 重建 embedding + outline */
  async saveDocumentContent(docId: number, text: string) {
    const doc = await this.prisma.knowledgeDocument.findUnique({ where: { id: docId } })
    if (!doc) throw new NotFoundException('文档不存在')
    if (!text || text.trim().length === 0) throw new BadRequestException('内容不能为空')
    if (doc.currentReadyVersionId) {
      throw new ConflictException('versioned_document_content_immutable')
    }

    // 1. 清除旧数据（幂等）
    await this.prisma.documentContent.deleteMany({ where: { documentId: docId } })
    await this.prisma.knowledgeChunk.deleteMany({ where: { documentId: docId } })
    await this.prisma.documentOutline.deleteMany({ where: { documentId: docId } })

    // 1a. ★ 写入 DocumentContent（使预览可展示编辑后的文本）
    await this.prisma.documentContent.create({
      data: {
        documentId: docId,
        knowledgeBaseId: doc.knowledgeBaseId,
        contentType: 'PAGE',
        content: text.trim(),
        charCount: text.trim().length,
        sortOrder: 0,
        metadata: { pageType: 'body', source: 'manual_edit' },
      },
    })

    // 2. 通过 blockifyService 重新分块
    const fakeResult: any = { fullText: text, contents: [{ type: 'PAGE', pageNumber: 1, sectionIndex: 0, content: text }], pageCount: 1, formatInfo: { parser: 'manual_edit' } }
    const blocks = await this.blockifyService.blockify(fakeResult, { docType: 'other', fileName: doc.fileName, parser: 'manual_edit', parseVersion: 'v5' })
    await this.blockifyService.saveBlocks(docId, doc.knowledgeBaseId, blocks)
    const chunks = this.blockifyService.buildChunksFromBlocks(blocks, { docType: 'other' })

    // 3. 写入新 chunks
    for (let i = 0; i < chunks.length; i++) {
      const ci = chunks[i];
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

    // 4. 重建语义 embedding
    await this.embedder.embedDocument(docId)

    // 5. 更新文档状态
    await this.prisma.knowledgeDocument.update({
      where: { id: docId },
      data: {
        chunkStatus: 2,
        totalChunks: chunks.length,
        failureReason: null,
        qualityStatus: 1,
        qualityCheckedAt: new Date(),
      },
    })

    // 6. 尝试提取 outline
    const isTextbook = /教材|教科书|必修|选择性必修/.test(doc.fileName)
    if (isTextbook && text.length > 1000) {
      try {
        const entries = this.outlineService.extractOutline(text)
        if (entries.length >= 3) {
          await this.outlineService.saveOutline(docId, entries)
        }
      } catch {}
    }

    await this.syncKbAfterDelete(doc.knowledgeBaseId)

    // 统计结果
    const newChunkCount = await this.prisma.knowledgeChunk.count({ where: { documentId: docId } })
    const newEmbeddingCount = await this.prisma.knowledgeEmbedding.count({ where: { chunk: { documentId: docId } } })
    const newOutlineCount = await this.prisma.documentOutline.count({ where: { documentId: docId } })
    const studentUsable = newChunkCount > 0 && newEmbeddingCount > 0

    return {
      message: '解析文本已保存',
      documentId: docId,
      oldTextLength: text.length,
      newTextLength: text.length,
      chunkCount: newChunkCount,
      embeddingCount: newEmbeddingCount,
      embeddingStatus: newEmbeddingCount > 0 ? 'ok' : 'failed',
      outlineStatus: newOutlineCount > 0 ? 'ok (' + newOutlineCount + ' 章)' : '无',
      studentUsableStatus: studentUsable ? 'true' : 'false',
    }
  }
}
