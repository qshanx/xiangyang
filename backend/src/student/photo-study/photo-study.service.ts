import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { Prisma, PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { StudentUploadedWrongQuestionService } from '../student-uploaded-wrong-question.service'
import { sourceImageData } from '../wrong-question-source-image'
import { StudentNotebooksService } from '../notebooks/student-notebooks.service'
import type { BatchView, CandidatePatch, CollectionStyle, EditableCard, PhotoMode, Region } from './photo-study.types'
import { cropRegions, validateRegions } from './photo-regions'
import { newCoaching, uploadedQuestionContext } from '../question-coaching/question-coaching.service'

const batchInclude = { pages: { select: { id: true, order: true, width: true, height: true }, orderBy: { order: 'asc' as const } }, candidates: { select: { id: true, revision: true, regions: true, selected: true, status: true, card: true, wrongQuestionId: true, error: true }, orderBy: { id: 'asc' as const } } }
const modes = new Set(['solve', 'teacher', 'collect'])
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const validId = (id: unknown) => { if (typeof id !== 'string' || !idPattern.test(id)) throw new BadRequestException('编号无效'); return id }
const validRequestId = (id: unknown) => { if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) throw new BadRequestException('requestId 无效'); return id }
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const initialPhotoCoaching = (card: any) => ({ ...newCoaching([uploadedQuestionContext(card)]), messages: [] })

@Injectable()
export class PhotoStudyService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient, private readonly notebooks: StudentNotebooksService, @Optional() private readonly uploads?: StudentUploadedWrongQuestionService) {}

  async startConversation(userId: number, candidateId: string, expectedRevision: number): Promise<{ wrongQuestionId: number }> {
    validId(candidateId)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    const result = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { session: true, batch: { include: { pages: true } } } })
      if (!candidate) throw new NotFoundException('题目不存在')
      // The persisted link replays the same result after a lost response or reload.
      if (candidate.wrongQuestionId) return { wrongQuestionId: candidate.wrongQuestionId }
      const card = candidate.card as any
      if (candidate.batch.collectionStyle !== 'manual_single' || candidate.batch.mode !== 'collect' || candidate.batch.status !== 'draft' || !candidate.selected || candidate.session || candidate.status !== 'ready' || candidate.revision !== expectedRevision || !card?.title || !card.type || typeof card.correctAnswer !== 'string' || !card.correctAnswer.trim() || !Array.isArray(card.options)) throw new ConflictException('请先完成题目识别')
      const image = await cropRegions(candidate.regions as Region[], candidate.batch.pages)
      const saved = await this.uploads!.saveImageConversation(tx, userId, image, { requestId: `photo-${candidateId}`, userAnswer: '', ...(candidate.batch.targetNotebookId ? { notebookId: candidate.batch.targetNotebookId } : {}) })
      await tx.photoStudyCandidate.update({ where: { id: candidateId }, data: { wrongQuestionId: saved.wrongQuestionId, status: 'collected', revision: { increment: 1 }, error: null } })
      // Do not discard unfinished regions in a historical multi-question draft.
      const remaining = await tx.photoStudyCandidate.count({ where: { batchId: candidate.batchId, selected: true, status: { not: 'collected' } } })
      const changed = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, status: 'draft', revision: candidate.batch.revision }, data: { ...(remaining ? {} : { status: 'completed' }), revision: { increment: 1 } } })
      if (!changed.count) throw new ConflictException('批次已更新，请刷新后重试')
      return { wrongQuestionId: saved.wrongQuestionId }
    })
    void this.uploads!.collectKnowledgeTags()
    return result
  }

  async startTeaching(userId: number, candidateId: string, requestId: string): Promise<{ sessionId: string }> {
    validId(candidateId)
    return this.receipt(userId, 'teacher:start', requestId, digest({ candidateId }), async tx => {
      // Lock the same row saveCandidate updates, then read its latest committed revision.
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { session: true, batch: true } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (candidate.session) return { sessionId: candidate.session.id }
      const card = candidate.card as any
      if (!card?.title || !card.type || typeof card.correctAnswer !== 'string' || !card.correctAnswer.trim() || !Array.isArray(card.options)) throw new BadRequestException('题卡不完整，请重新识别')
      if (candidate.wrongQuestionId) {
        if (candidate.batch.collectionStyle !== 'manual_single' || candidate.batch.mode !== 'collect' || candidate.batch.status !== 'completed' || !candidate.selected || candidate.status !== 'collected') throw new ConflictException('题目已收录，请从错题本继续学习')
        const session = await tx.photoStudySession.create({ data: { userId, candidateId, coachingState: initialPhotoCoaching(card) as any } })
        return { sessionId: session.id }
      }
      if (candidate.batch.status !== 'draft' || !candidate.selected || candidate.status !== 'ready') throw new ConflictException('请先完成题目识别')
      const claim = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: candidate.revision, status: 'ready', session: { is: null } }, data: { revision: { increment: 1 } } })
      if (claim.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const batchClaim = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: candidate.batch.revision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchClaim.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const session = await tx.photoStudySession.create({ data: { userId, candidateId, coachingState: initialPhotoCoaching(card) as any } })
      return { sessionId: session.id }
    })
  }

  private view(row: any): BatchView {
    return {
      id: row.id, revision: row.revision, mode: row.mode, collectionStyle: row.collectionStyle, targetNotebookId: row.targetNotebookId, status: row.status,
      pages: row.pages.map((page: any) => ({ id: page.id, order: page.order, width: page.width, height: page.height })),
      candidates: row.candidates.map((candidate: any) => ({
        id: candidate.id, revision: candidate.revision, regions: candidate.regions as Region[], selected: candidate.selected,
        status: candidate.status, card: this.editableCard(candidate.card), wrongQuestionId: candidate.wrongQuestionId, error: candidate.error,
      })),
    }
  }

  private editableCard(value: unknown): EditableCard | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const card = value as Record<string, any>
    return { title: card.title, type: card.type, subject: card.subject ?? null, options: card.options ?? [], userAnswer: card.userAnswer ?? '' }
  }

  private async owned(userId: number, id: string, tx: Prisma.TransactionClient | PrismaClient = this.prisma) {
    const row = await tx.photoStudyBatch.findFirst({ where: { id: validId(id), userId }, include: batchInclude })
    if (!row) throw new NotFoundException('拍题批次不存在')
    return row
  }

  private async receipt<T>(userId: number, operation: string, requestId: string, fingerprint: string, action: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    validRequestId(requestId)
    try {
      return await this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`${userId}:${operation}:${requestId}`}, 0))`
        const existing = await tx.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation, requestId } } })
        if (existing) {
          if (existing.fingerprint !== fingerprint) throw new ConflictException('请求编号已用于其他内容')
          return existing.result as T
        }
        const result = await action(tx)
        await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint, result: result as Prisma.InputJsonValue } })
        return result
      })
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error
      const raced = await this.prisma.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation, requestId } } })
      if (raced && raced.fingerprint === fingerprint) return raced.result as T
      throw new ConflictException('请求编号已用于其他内容')
    }
  }

  async createBatch(userId: number, mode: PhotoMode, requestId: string, targetNotebookId: number | null = null, collectionStyle: CollectionStyle = 'batch'): Promise<BatchView> {
    if (!modes.has(mode)) throw new BadRequestException('拍题模式无效')
    if (!['batch', 'manual_single'].includes(collectionStyle) || (collectionStyle === 'manual_single' && mode !== 'collect')) throw new BadRequestException('收录方式无效')
    if (targetNotebookId !== null) {
      if (!Number.isSafeInteger(targetNotebookId) || targetNotebookId < 1) throw new BadRequestException('错题本编号无效')
      await this.notebooks.requireOwned(userId, targetNotebookId)
    }
    return this.receipt(userId, 'batch:create', requestId, digest({ mode, targetNotebookId, ...(collectionStyle === 'manual_single' ? { collectionStyle } : {}) }), async tx => {
      const row = await tx.photoStudyBatch.create({ data: { userId, mode, targetNotebookId, collectionStyle }, include: batchInclude })
      return this.view(row)
    })
  }

  async readBatch(userId: number, id: string): Promise<BatchView> { return this.view(await this.owned(userId, id)) }

  async latestDraft(userId: number): Promise<BatchView | null> {
    const row = await this.prisma.photoStudyBatch.findFirst({ where: { userId, mode: 'collect', status: 'draft' }, orderBy: { updatedAt: 'desc' }, include: batchInclude })
    return row ? this.view(row) : null
  }

  async listDrafts(userId: number, offset: number): Promise<{ items: BatchView[]; nextOffset: number | null }> {
    const rows = await this.prisma.photoStudyBatch.findMany({
      where: { userId, mode: 'collect', status: 'draft' },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: offset, take: 21, include: batchInclude,
    })
    return { items: rows.slice(0, 20).map(row => this.view(row)), nextOffset: rows.length > 20 ? offset + 20 : null }
  }

  async updateTarget(userId: number, id: string, targetNotebookId: number | null, expectedRevision: number, requestId: string): Promise<BatchView> {
    if (targetNotebookId !== null) {
      if (!Number.isSafeInteger(targetNotebookId) || targetNotebookId < 1) throw new BadRequestException('错题本编号无效')
      await this.notebooks.requireOwned(userId, targetNotebookId)
    }
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `batch:target:${validId(id)}`, requestId, digest({ targetNotebookId, expectedRevision }), async tx => {
      const batch = await this.owned(userId, id, tx)
      if (batch.status !== 'draft') throw new ConflictException('批次已结束')
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, revision: expectedRevision, status: 'draft' }, data: { targetNotebookId, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      return this.view(await this.owned(userId, id, tx))
    })
  }

  async savePage(userId: number, batchId: string, file: Express.Multer.File, requestId: string): Promise<BatchView> {
    validRequestId(requestId)
    if (!file?.buffer) throw new BadRequestException('请选择题图')
    const source = sourceImageData(file.mimetype, file.buffer)
    let normalized: Buffer, width: number, height: number
    try {
      const image = sharp(source.data).rotate()
      const metadata = await image.metadata()
      if (!metadata.width || !metadata.height || metadata.width < 1 || metadata.height < 1 || metadata.width > 20000 || metadata.height > 20000) throw new Error('invalid dimensions')
      normalized = await image.toBuffer()
      const dimensions = await sharp(normalized).metadata()
      width = dimensions.width!; height = dimensions.height!
    } catch { throw new BadRequestException('图片无法解码或尺寸无效') }
    const sha256 = createHash('sha256').update(normalized).digest('hex')
    return this.receipt(userId, `page:save:${validId(batchId)}`, requestId, digest({ batchId, sha256 }), async tx => {
      const batch = await this.owned(userId, batchId, tx)
      if (batch.status !== 'draft') throw new ConflictException('批次已结束')
      const changed = await tx.photoStudyBatch.updateMany({ where: { id: batchId, userId, revision: batch.revision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      await tx.photoStudyPage.create({ data: { batchId, uploadKey: requestId, sha256, mimeType: source.mimeType, data: normalized, width, height, order: batch.pages.length } })
      return this.view(await this.owned(userId, batchId, tx))
    })
  }

  async readPageImage(userId: number, id: string): Promise<{ mimeType: string; data: Buffer }> {
    const page = await this.prisma.photoStudyPage.findFirst({ where: { id: validId(id), batch: { userId } }, select: { mimeType: true, data: true } })
    if (!page) throw new NotFoundException('图片不存在')
    return { mimeType: page.mimeType, data: Buffer.from(page.data) }
  }

  async createCandidate(userId: number, batchId: string, regions: Region[], expectedRevision: number, requestId: string): Promise<BatchView> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `candidate:create:${validId(batchId)}`, requestId, digest({ regions, expectedRevision }), async tx => {
      const batch = await this.owned(userId, batchId, tx)
      if (batch.status !== 'draft') throw new ConflictException('批次已结束')
      const checked = validateRegions(regions, batch.pages)
      const changed = await tx.photoStudyBatch.updateMany({ where: { id: batchId, userId, revision: expectedRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      await tx.photoStudyCandidate.create({ data: { batchId, regions: checked as unknown as Prisma.InputJsonValue } })
      return this.view(await this.owned(userId, batchId, tx))
    })
  }

  async saveCandidate(userId: number, batchId: string, candidateId: string, expectedRevision: number, patch: CandidatePatch, requestId: string): Promise<BatchView> {
    validId(candidateId)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(key => !['regions', 'selected', 'card'].includes(key)) || !Object.keys(patch).length) throw new BadRequestException('修改内容无效')
    if (patch.selected !== undefined && typeof patch.selected !== 'boolean') throw new BadRequestException('选择状态无效')
    if (patch.regions !== undefined && !Array.isArray(patch.regions)) throw new BadRequestException('题目区域无效')
    if (patch.card !== undefined && patch.card !== null && (typeof patch.card !== 'object' || Array.isArray(patch.card) || typeof patch.card.title !== 'string' || typeof patch.card.type !== 'string' || (patch.card.subject !== null && typeof patch.card.subject !== 'string') || !Array.isArray(patch.card.options) || patch.card.options.some(option => !option || typeof option !== 'object' || Array.isArray(option) || typeof option.label !== 'string' || typeof option.content !== 'string') || typeof patch.card.userAnswer !== 'string' || Object.keys(patch.card).some(key => !['title', 'type', 'subject', 'options', 'userAnswer'].includes(key)))) throw new BadRequestException('题卡无效')
    return this.receipt(userId, `candidate:save:${candidateId}`, requestId, digest({ batchId, expectedRevision, patch }), async tx => {
      const batch = await this.owned(userId, batchId, tx)
      if (batch.status !== 'draft') throw new ConflictException('批次已结束')
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batchId }, include: { session: { select: { id: true } } } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (candidate.status === 'collected' || candidate.wrongQuestionId !== null || candidate.session) throw new ConflictException('题目已有学习记录，请新建题目')
      const checkedRegions = patch.regions === undefined ? undefined : validateRegions(patch.regions, batch.pages)
      const editedCard = patch.card && { ...(candidate.card as Record<string, unknown>), ...patch.card }
      const regionsChanged = patch.regions !== undefined
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, batchId, revision: expectedRevision, status: { not: 'collected' }, wrongQuestionId: null, session: { is: null } }, data: {
        ...(patch.selected !== undefined ? { selected: patch.selected } : {}),
        ...(patch.selected === false && candidate.status === 'recognizing' ? { status: 'located', error: null } : {}),
        ...(checkedRegions !== undefined ? { regions: checkedRegions as unknown as Prisma.InputJsonValue } : {}),
        ...(patch.card !== undefined ? { card: patch.card === null ? Prisma.DbNull : editedCard as Prisma.InputJsonValue } : regionsChanged ? { card: Prisma.DbNull } : {}),
        ...(regionsChanged ? { solution: Prisma.DbNull, status: 'located', error: null } : {}),
        revision: { increment: 1 },
      } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: batchId, userId, revision: batch.revision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      return this.view(await this.owned(userId, batchId, tx))
    })
  }

  async abandon(userId: number, id: string, expectedRevision: number, requestId: string): Promise<BatchView> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `batch:abandon:${validId(id)}`, requestId, digest({ expectedRevision }), async tx => {
      await this.owned(userId, id, tx)
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, status: 'draft', revision: expectedRevision }, data: { status: 'abandoned', revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      return this.view(await this.owned(userId, id, tx))
    })
  }

  async complete(userId: number, id: string, expectedRevision: number, requestId: string): Promise<BatchView> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `batch:complete:${validId(id)}`, requestId, digest({ expectedRevision }), async tx => {
      await this.owned(userId, id, tx)
      // Collection takes candidate locks before updating the batch; keep the same order.
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE batch_id = ${id}::uuid ORDER BY id FOR UPDATE`
      const batch = await this.owned(userId, id, tx)
      if (batch.collectionStyle !== 'manual_single' || batch.mode !== 'collect') throw new ConflictException('此批次不能手动完成')
      if (batch.status !== 'draft') throw new ConflictException('批次已结束')
      if (batch.revision !== expectedRevision) throw new ConflictException('内容已更新，请重新加载')
      if (!batch.candidates.some(candidate => candidate.status === 'collected')) throw new ConflictException('请先收录至少一道题')
      if (batch.candidates.some(candidate => candidate.status === 'recognizing' || (candidate.selected && candidate.status !== 'collected'))) throw new ConflictException('请先处理当前题目')
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, revision: expectedRevision, status: 'draft', collectionStyle: 'manual_single' }, data: { status: 'completed', revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      return this.view(await this.owned(userId, id, tx))
    })
  }
}
