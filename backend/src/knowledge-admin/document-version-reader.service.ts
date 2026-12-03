import { BadRequestException, ConflictException, ForbiddenException, HttpException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { DOCUMENT_VERSION_CURSOR_CODEC, DocumentVersionCursorCodec } from './document-version-cursor'
import { ReadyVersionDiffDto, VersionCompletenessDto, VersionOutlinePageDto, VersionOutlineSummaryDto, VersionPageDto, VersionSummaryDto } from './dto/document-version.dto'

const VERSION_REF = /^document-version:([1-9]\d*):([1-9]\d*)$/
const HASH = /^[a-f0-9]{64}$/
const VERSION_SORT = 'generation:desc,versionRef:desc'
const OUTLINE_SORT = 'chapterNo:asc,sortOrder:asc,outlineRef:asc'

type ReadContext = { actorId: string; activeRole: string; documentId: number; cursor?: string; limit: number }
type VersionReadContext = ReadContext & { versionRef: string }

@Injectable()
export class DocumentVersionReaderService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(DOCUMENT_VERSION_CURSOR_CODEC) private readonly cursors: DocumentVersionCursorCodec,
  ) {}

  async listVersions(input: ReadContext): Promise<VersionPageDto> {
    this.assertListInput(input)
    this.cursors.assertReady()
    const binding = { actorId: input.actorId, documentId: input.documentId, view: 'versions' as const, sort: VERSION_SORT, limit: input.limit }
    const after = input.cursor === undefined ? undefined : this.readVersionLast(this.cursors.open(input.cursor, binding))
    return this.storage(async () => {
      await this.authorizeDocument(input.documentId, input.actorId, input.activeRole)
      const rows = await (this.prisma as any).knowledgeDocumentVersion.findMany({
        where: {
          documentId: input.documentId,
          ...(after ? { OR: [{ generation: { lt: after.generation } }, { generation: after.generation, versionRef: { lt: after.versionRef } }] } : {}),
        },
        orderBy: [{ generation: 'desc' }, { versionRef: 'desc' }],
        take: input.limit + 1,
        select: this.versionSelect(),
      })
      const page = rows.slice(0, input.limit).map((row: any) => this.summary(row))
      const last = page.at(-1)
      return { items: page, nextCursor: rows.length > input.limit && last ? this.cursors.seal(binding, { generation: last.generation, versionRef: last.versionRef }) : null }
    })
  }

  async listOutline(input: VersionReadContext): Promise<VersionOutlinePageDto> {
    this.assertListInput(input)
    this.cursors.assertReady()
    const versionIdentity = this.parseVersionRef(input.versionRef)
    if (versionIdentity.documentId !== input.documentId) throw new ConflictException('文档版本不属于该逻辑文档')
    const binding = { actorId: input.actorId, documentId: input.documentId, versionRef: input.versionRef, view: 'outline' as const, sort: OUTLINE_SORT, limit: input.limit }
    const after = input.cursor === undefined ? undefined : this.readOutlineLast(this.cursors.open(input.cursor, binding))
    return this.storage(async () => {
      await this.authorizeDocument(input.documentId, input.actorId, input.activeRole)
      const version = await this.version(input.documentId, input.versionRef)
      this.assertVersion(version)
      const rows = await (this.prisma as any).documentOutlineVersion.findMany({
        where: {
          documentVersionId: version.id,
          ...(after ? { OR: [
            { chapterNo: { gt: after.chapterNo } },
            { chapterNo: after.chapterNo, sortOrder: { gt: after.sortOrder } },
            { chapterNo: after.chapterNo, sortOrder: after.sortOrder, outlineRef: { gt: after.outlineRef } },
          ] } : {}),
        },
        orderBy: [{ chapterNo: 'asc' }, { sortOrder: 'asc' }, { outlineRef: 'asc' }],
        take: input.limit + 1,
        select: {
          outlineRef: true, chapterNo: true, chapterTitle: true, pageStart: true, pageEnd: true, sortOrder: true, contentHash: true,
          sections: { orderBy: [{ sortOrder: 'asc' }, { sectionRef: 'asc' }], select: { sectionRef: true, sectionNo: true, sectionTitle: true, pageNumber: true, sortOrder: true, contentHash: true } },
        },
      })
      const page = rows.slice(0, input.limit).map((row: any) => this.outlineSummary(row, version.versionRef))
      const last = page.at(-1)
      return { items: page, nextCursor: rows.length > input.limit && last ? this.cursors.seal(binding, { chapterNo: last.chapterNo, sortOrder: last.sortOrder, outlineRef: last.outlineRef }) : null }
    })
  }

  async compareReadyVersions(input: Omit<ReadContext, 'cursor' | 'limit'> & { leftVersionRef: string; rightVersionRef: string }): Promise<ReadyVersionDiffDto> {
    this.assertActorDocument(input)
    const leftIdentity = this.parseVersionRef(input.leftVersionRef)
    const rightIdentity = this.parseVersionRef(input.rightVersionRef)
    if (leftIdentity.documentId !== input.documentId || rightIdentity.documentId !== input.documentId || input.leftVersionRef === input.rightVersionRef) {
      throw new ConflictException('比较版本必须属于同一逻辑文档且彼此不同')
    }
    return this.storage(async () => {
      await this.authorizeDocument(input.documentId, input.actorId, input.activeRole)
      const rows = await (this.prisma as any).knowledgeDocumentVersion.findMany({
        where: { documentId: input.documentId, versionRef: { in: [input.leftVersionRef, input.rightVersionRef] } },
        select: this.versionSelect(),
      })
      if (rows.length !== 2) throw new NotFoundException('文档版本不存在')
      const left = rows.find((row: any) => row.versionRef === input.leftVersionRef)
      const right = rows.find((row: any) => row.versionRef === input.rightVersionRef)
      this.assertVersion(left); this.assertVersion(right)
      if (left.status !== 'ready' || right.status !== 'ready') throw new ConflictException('仅可比较 ready 文档版本')
      const [leftRange, rightRange] = await Promise.all([this.outlineRange(left.id), this.outlineRange(right.id)])
      const leftSummary = { ...this.completeness(left), ...leftRange, structureHashSummary: this.hashSummary(left.structureContentHash) }
      const rightSummary = { ...this.completeness(right), ...rightRange, structureHashSummary: this.hashSummary(right.structureContentHash) }
      return {
        left: { versionRef: left.versionRef, title: left.displayTitleSnapshot, generation: left.generation, summary: leftSummary },
        right: { versionRef: right.versionRef, title: right.displayTitleSnapshot, generation: right.generation, summary: rightSummary },
        changes: {
          title: left.displayTitleSnapshot !== right.displayTitleSnapshot,
          pages: leftRange.pageStart !== rightRange.pageStart || leftRange.pageEnd !== rightRange.pageEnd,
          sortOrder: leftRange.sortOrderStart !== rightRange.sortOrderStart || leftRange.sortOrderEnd !== rightRange.sortOrderEnd,
          structureHash: leftSummary.structureHashSummary !== rightSummary.structureHashSummary,
          completeness: JSON.stringify(this.completeness(left)) !== JSON.stringify(this.completeness(right)),
        },
      }
    })
  }

  /**
   * Reusable resource-level check for version-private document artifacts.
   * Controller permissions grant access to the administration capability;
   * this check grants access to the particular knowledge base.
   */
  async authorizeDocument(documentId: number, actorId: string, activeRole: string) {
    const document = await (this.prisma as any).knowledgeDocument.findUnique({ where: { id: documentId }, select: { id: true, knowledgeBaseId: true } })
    if (!document) throw new NotFoundException('文档不存在')
    await this.authorizeKnowledgeBase(document.knowledgeBaseId, actorId, activeRole, 'view')
    return document
  }

  async authorizeKnowledgeBase(knowledgeBaseId: number, actorId: string, activeRole: string, access: 'view' | 'edit') {
    if (typeof activeRole !== 'string' || !activeRole) throw new ForbiddenException('缺少当前角色')
    if (access === 'edit' && !activeRole.startsWith('admin_')) throw new ForbiddenException('当前角色不可管理教材')
    const userId = Number(actorId.slice('user:'.length))
    const roles = await (this.prisma as any).userRole.findMany({
      where: { userId, role: { name: activeRole } },
      include: { role: { select: { name: true } } },
    })
    const currentRoles = roles.filter((membership: any) => membership.role?.name === activeRole)
    if (currentRoles.length === 0) throw new ForbiddenException('当前角色不可用')
    if (activeRole === 'admin_super') return
    const roleIds = currentRoles.map((membership: any) => membership.roleId).filter((roleId: unknown) => Number.isSafeInteger(roleId))
    const grants: any[] = [{ grantType: 'user', grantId: userId }]
    if (roleIds.length > 0) grants.push({ grantType: 'role', grantId: { in: roleIds } })
    const permissions = await (this.prisma as any).knowledgeBasePermission.findMany({
      where: {
        knowledgeBaseId,
        OR: grants,
        permissionLevel: { in: access === 'edit' ? ['edit', 'manage'] : ['view', 'edit', 'manage', 'audit'] },
      },
      select: { id: true },
      take: 1,
    })
    if (permissions.length === 0) throw new ForbiddenException(access === 'edit' ? '无权向该知识库上传教材' : '无权读取该知识库的文档版本')
  }

  private async version(documentId: number, versionRef: string) {
    const rows = await (this.prisma as any).knowledgeDocumentVersion.findMany({ where: { documentId, versionRef }, take: 1, select: this.versionSelect() })
    if (!rows[0]) throw new NotFoundException('文档版本不存在')
    if (rows[0].documentId !== documentId || rows[0].versionRef !== versionRef) throw new ConflictException('文档版本数据不合法')
    return rows[0]
  }

  private async outlineRange(documentVersionId: number) {
    const rows = await (this.prisma as any).documentOutlineVersion.findMany({ where: { documentVersionId }, orderBy: [{ chapterNo: 'asc' }, { sortOrder: 'asc' }, { outlineRef: 'asc' }], select: { pageStart: true, pageEnd: true, sortOrder: true } })
    return {
      pageStart: rows.length ? rows[0].pageStart : null,
      pageEnd: rows.length ? rows.at(-1).pageEnd : null,
      sortOrderStart: rows.length ? rows[0].sortOrder : null,
      sortOrderEnd: rows.length ? rows.at(-1).sortOrder : null,
    }
  }

  private versionSelect() {
    return {
      id: true, versionRef: true, documentId: true, generation: true, status: true, displayTitleSnapshot: true,
      sourceFileNameSnapshot: true, sourceFileType: true, sourceFileSizeBytes: true, sourceFileHash: true, structureContentHash: true,
      retrievalMode: true, retrievalModelAlias: true, retrievalDimension: true,
      failureCode: true,
      qualityReview: { select: { status: true, modelAlias: true, policyVersion: true, failureCode: true, result: true } },
      retrievalPointer: { select: { embeddingGeneration: { select: { embeddingGenerationRef: true, status: true, modelAlias: true, dimension: true, _count: { select: { vectors: true } } } } } },
      createdAt: true, readyAt: true, source: { select: { id: true, sha256: true } }, _count: { select: { contents: true, blocks: true, chunks: true, outlines: true, sections: true } },
    }
  }

  private summary(row: any): VersionSummaryDto {
    this.assertVersion(row)
    return {
      ...(row.status === 'failed' ? { failureCode: this.publicFailureCode(row.failureCode) } : {}),
      ...(row.qualityReview ? { qualityReview: {
        status: row.qualityReview.status, modelAlias: row.qualityReview.modelAlias,
        policyVersion: row.qualityReview.policyVersion, failureCode: this.publicFailureCode(row.qualityReview.failureCode),
        lowConfidence: row.qualityReview.result?.lowConfidence === true,
        reasons: Array.isArray(row.qualityReview.result?.reasons)
          ? row.qualityReview.result.reasons.filter((value: unknown) => typeof value === 'string').slice(0, 8).map((value: string) => value.slice(0, 300))
          : [],
      } } : {}),
      ...(row.retrievalMode === 'lexical' || row.retrievalMode === 'vector' ? { retrieval: {
        mode: row.retrievalMode, modelAlias: row.retrievalModelAlias, dimension: row.retrievalDimension,
        generationRef: row.retrievalPointer?.embeddingGeneration?.embeddingGenerationRef ?? null,
        generationStatus: row.retrievalPointer?.embeddingGeneration?.status ?? null,
        generationModelAlias: row.retrievalPointer?.embeddingGeneration?.modelAlias ?? null,
        generationDimension: row.retrievalPointer?.embeddingGeneration?.dimension ?? null,
        vectorCount: row.retrievalPointer?.embeddingGeneration?._count.vectors ?? 0, chunkCount: row._count.chunks,
      } } : {}),
      versionRef: row.versionRef, generation: row.generation, status: row.status, title: row.displayTitleSnapshot,
      fileName: row.sourceFileNameSnapshot, mediaType: row.sourceFileType, sizeBytes: row.sourceFileSizeBytes,
      sourceHashSummary: this.hashSummary(row.sourceFileHash), structureHashSummary: row.structureContentHash ? this.hashSummary(row.structureContentHash) : null,
      createdAt: new Date(row.createdAt).toISOString(), readyAt: row.readyAt ? new Date(row.readyAt).toISOString() : null, completeness: this.completeness(row),
    }
  }

  private publicFailureCode(value: unknown): string | null {
    if (value === undefined || value === null) return null
    return typeof value === 'string' && /^[A-Za-z0-9_]{1,100}$/.test(value) ? value : 'UNCLASSIFIED_FAILURE'
  }

  private outlineSummary(row: any, versionRef: string): VersionOutlineSummaryDto {
    const expectedOutlineRef = `document-outline-version:${versionRef}:${row.chapterNo}`
    if (row.outlineRef !== expectedOutlineRef || !Number.isInteger(row.chapterNo) || !Number.isInteger(row.sortOrder) || typeof row.chapterTitle !== 'string' || !HASH.test(row.contentHash)) {
      throw new ConflictException('目录版本数据不合法')
    }
    const sections = (row.sections || []).map((section: any) => {
      if (section.sectionRef !== `document-section-version:${row.outlineRef}:${section.sectionNo}` || typeof section.sectionNo !== 'string' || !section.sectionNo || typeof section.sectionTitle !== 'string' || !Number.isInteger(section.sortOrder) || !HASH.test(section.contentHash)) throw new ConflictException('章节版本数据不合法')
      return { sectionRef: section.sectionRef, title: section.sectionTitle, pageNumber: section.pageNumber, sortOrder: section.sortOrder, contentHashSummary: this.hashSummary(section.contentHash) }
    })
    return { outlineRef: row.outlineRef, title: row.chapterTitle, chapterNo: row.chapterNo, pageStart: row.pageStart, pageEnd: row.pageEnd, sortOrder: row.sortOrder, contentHashSummary: this.hashSummary(row.contentHash), completeness: { sections: sections.length }, sections }
  }

  private completeness(row: any): VersionCompletenessDto {
    const count = row._count || {}
    return { source: Boolean(row.source), contents: count.contents || 0, blocks: count.blocks || 0, chunks: count.chunks || 0, outlines: count.outlines || 0, sections: count.sections || 0 }
  }

  private assertVersion(row: any): void {
    const identity = row ? this.readVersionIdentity(row.versionRef) : null
    if (!row || !identity || identity.documentId !== row.documentId || identity.generation !== row.generation || !Number.isSafeInteger(row.documentId)
      || !Number.isSafeInteger(row.generation) || row.generation < 1 || !['building', 'ready', 'failed'].includes(row.status)
      || typeof row.sourceFileNameSnapshot !== 'string' || typeof row.sourceFileType !== 'string' || !Number.isInteger(row.sourceFileSizeBytes) || row.sourceFileSizeBytes < 0 || !HASH.test(row.sourceFileHash)
      || (row.structureContentHash !== null && row.structureContentHash !== undefined && !HASH.test(row.structureContentHash))
      || (row.status === 'ready' && (!HASH.test(row.structureContentHash || '') || !row.source || !HASH.test(row.source.sha256 || '') || row.source.sha256 !== row.sourceFileHash))) {
      throw new ConflictException('文档版本数据不合法')
    }
  }

  private assertListInput(input: ReadContext): void {
    this.assertActorDocument(input)
    if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100 || (input.cursor !== undefined && (typeof input.cursor !== 'string' || !input.cursor.trim()))) {
      throw new BadRequestException('版本分页参数不合法')
    }
  }

  private assertActorDocument(input: { actorId: string; documentId: number }): void {
    if (typeof input.actorId !== 'string' || !/^user:[1-9]\d*$/.test(input.actorId) || !Number.isSafeInteger(input.documentId) || input.documentId < 1) throw new BadRequestException('版本读取参数不合法')
  }

  private parseVersionRef(value: string): { documentId: number; generation: number } {
    const identity = this.readVersionIdentity(value)
    if (!identity) throw new BadRequestException('文档版本引用不合法')
    return identity
  }

  private readVersionLast(value: Record<string, unknown>) {
    if (!Number.isSafeInteger(value.generation) || (value.generation as number) < 1 || !this.isVersionRef(value.versionRef)) throw new BadRequestException('版本分页游标不合法')
    return { generation: value.generation as number, versionRef: value.versionRef as string }
  }

  private readOutlineLast(value: Record<string, unknown>) {
    if (!Number.isSafeInteger(value.chapterNo) || !Number.isSafeInteger(value.sortOrder) || !this.isOutlineRef(value.outlineRef)) throw new BadRequestException('目录分页游标不合法')
    return { chapterNo: value.chapterNo as number, sortOrder: value.sortOrder as number, outlineRef: value.outlineRef as string }
  }

  private hashSummary(value: string): string { return value.slice(0, 12) }
  private isVersionRef(value: unknown): value is string { return this.readVersionIdentity(value) !== null }
  private readVersionIdentity(value: unknown): { documentId: number; generation: number } | null {
    const match = typeof value === 'string' ? VERSION_REF.exec(value) : null
    if (!match) return null
    const documentId = Number(match[1])
    const generation = Number(match[2])
    return Number.isSafeInteger(documentId) && Number.isSafeInteger(generation) ? { documentId, generation } : null
  }
  private isOutlineRef(value: unknown): value is string { return typeof value === 'string' && /^document-outline-version:document-version:[1-9]\d*:[1-9]\d*:[1-9]\d*$/.test(value) }

  private async storage<T>(operation: () => Promise<T>): Promise<T> {
    try { return await operation() } catch (error) {
      if (error instanceof HttpException) throw error
      throw new ServiceUnavailableException('版本读取暂不可用')
    }
  }
}
