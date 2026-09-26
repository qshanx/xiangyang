import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { StudentWrongQuestionAiAnalysisService, type UploadedWrongQuestionCard } from '../student-wrong-question-ai-analysis.service'
import { PHOTO_COLLECTION_OWNER, type PhotoCollectionOwner } from '../../learning-core/correction/public/v1'
import { createPhotoUploadedContent } from '../student-uploaded-wrong-question.service'
import type { CollectionResult, Region, SolveView } from './photo-study.types'

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const validId = (id: string) => { if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new BadRequestException('编号无效') }
const validRequest = (id: string) => { if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) throw new BadRequestException('requestId 无效') }

@Injectable()
export class PhotoCollectionService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient, private readonly ai: StudentWrongQuestionAiAnalysisService,
    @Inject(PHOTO_COLLECTION_OWNER) private readonly owner: PhotoCollectionOwner) {}

  async collect(userId: number, batchId: string, candidateIds: string[], requestId: string): Promise<CollectionResult[]> {
    validId(batchId); validRequest(requestId)
    if (!Array.isArray(candidateIds) || !candidateIds.length || candidateIds.length > 100 || new Set(candidateIds).size !== candidateIds.length) throw new BadRequestException('请选择题目')
    candidateIds.forEach(validId)
    // Authorize the entire selection before any content/model work.
    const batch = await this.prisma.photoStudyBatch.findFirst({ where: { id: batchId, userId } })
    if (!batch) throw new NotFoundException('拍题批次不存在')
    const count = await this.prisma.photoStudyCandidate.count({ where: { id: { in: candidateIds }, batchId, batch: { userId } } })
    if (count !== candidateIds.length) throw new NotFoundException('题目不存在')
    const fingerprint = digest({ candidateIds })
    const operation = `batch:collect:${batchId}`
    // The manifest binds a request to its selection; only successful item receipts are final.
    await this.prisma.$transaction(async tx => {
      await this.lockReceipt(tx, userId, operation, requestId)
      if (!await this.replay(tx, userId, operation, requestId, fingerprint)) {
        await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint, result: { candidateIds } } })
      }
    })
    const results: CollectionResult[] = []
    for (const candidateId of candidateIds) {
      try { results.push(await this.collectItem(userId, candidateId, requestId, fingerprint, batch.targetNotebookId)) }
      catch (error) {
        const message = error instanceof BadRequestException || error instanceof ConflictException || error instanceof NotFoundException
          ? error.message : '收录未完成，请重试'
        results.push({ candidateId, wrongQuestionId: null, error: message })
      }
    }
    return results
  }

  private async collectItem(userId: number, candidateId: string, requestId: string, fingerprint: string, targetNotebookId: number | null): Promise<CollectionResult> {
    const operation = `candidate:collect:${candidateId}`
    const initial = await this.ownedCandidate(userId, candidateId)
    const replay = await this.replay(this.prisma, userId, operation, requestId, fingerprint)
    if (replay) return replay as CollectionResult
    if (initial.wrongQuestionId) return { candidateId, wrongQuestionId: initial.wrongQuestionId, error: null }
    if (initial.batch.targetNotebookId !== targetNotebookId) throw new ConflictException('目标错题本已更新，请重新加载')
    if (initial.batch.status !== 'draft' || !initial.selected) throw new ConflictException('请先选择待收录题目')
    if (!initial.batch.targetNotebookId) throw new BadRequestException('请选择目标错题本')
    const book = await this.prisma.studentWrongQuestionNotebook.findFirst({ where: { id: initial.batch.targetNotebookId, userId }, select: { id: true } })
    if (!book) throw new NotFoundException('错题本不存在')
    const card = this.card(initial)
    const cached = initial.solution as SolveView | null
    const reviewed = cached ? { correctAnswer: cached.answer, analysis: cached.explanation } : await this.ai.reviewUploadedQuestion(card, true)
    if (!reviewed.correctAnswer?.trim() || !reviewed.analysis?.trim()) throw new ConflictException('解答未完成，请重试')
    Object.assign(card, reviewed)
    return this.prisma.$transaction(async tx => {
      await this.lockReceipt(tx, userId, operation, requestId)
      const replay = await this.replay(tx, userId, operation, requestId, fingerprint)
      if (replay) return replay as CollectionResult
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await this.ownedCandidate(userId, candidateId, tx)
      if (candidate.wrongQuestionId) return { candidateId, wrongQuestionId: candidate.wrongQuestionId, error: null }
      if (candidate.revision !== initial.revision || !candidate.selected) throw new ConflictException('内容已更新，请重新加载')
      // A concurrently completed explicit solve is the canonical review of this unchanged card.
      const completed = candidate.solution as SolveView | null
      if (completed) Object.assign(card, { correctAnswer: completed.answer, analysis: completed.explanation })
      // Candidate before batch, matching teaching/edit lock order. Target changes fence the AI result.
      const claimed = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: initial.batch.revision, targetNotebookId: book.id, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (claimed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const question = await createPhotoUploadedContent(tx, userId, card, `photo-study:${candidateId}`)
      const wrong = await this.owner.create({ userId, notebookId: book.id, questionId: question.id, userAnswer: card.userAnswer || '', correctAnswer: card.correctAnswer,
        analysis: card.analysis, errorReason: card.errorReason || '待确认', remediation: card.remediation || '', difficulty: card.difficulty || 2,
        sourceVersion: digest({ card, regions: candidate.regions }), sourceContextRef: `photo-study:${candidateId}`, card }, tx)
      await tx.photoStudyCandidate.update({ where: { id: candidateId }, data: { wrongQuestionId: wrong.id, status: 'collected', card,
        solution: { candidateId, revision: candidate.revision + 1, answer: card.correctAnswer, explanation: card.analysis }, revision: { increment: 1 } } })
      await this.fenceChangedContext(tx, userId, candidateId, candidate.card, card)
      const remaining = await tx.photoStudyCandidate.findMany({ where: { batchId: candidate.batchId }, select: { selected: true, status: true, regions: true } })
      const pages = await tx.photoStudyPage.findMany({ where: { batchId: candidate.batchId }, select: { id: true } })
      const processedPages = new Set(remaining.flatMap(item => (item.regions as Region[]).map(region => region.pageId)))
      if (remaining.every(item => !item.selected || item.status === 'collected') && pages.every(page => processedPages.has(page.id))) {
        await tx.photoStudyBatch.update({ where: { id: candidate.batchId }, data: { status: 'completed' } })
      }
      const result = { candidateId, wrongQuestionId: wrong.id, error: null }
      await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint, result } })
      return result
    })
  }

  async solve(userId: number, candidateId: string, expectedRevision: number, requestId: string): Promise<SolveView> {
    validId(candidateId); validRequest(requestId)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    const operation = `candidate:solve:${candidateId}`, fingerprint = digest({ expectedRevision })
    const initial = await this.ownedCandidate(userId, candidateId)
    const replay = await this.replay(this.prisma, userId, operation, requestId, fingerprint)
    if (replay) return replay as SolveView
    if (initial.revision !== expectedRevision || initial.batch.status === 'abandoned') throw new ConflictException('内容已更新，请重新加载')
    const card = this.card(initial)
    const cached = initial.solution as SolveView | null
    const reviewed = cached ? { correctAnswer: cached.answer, analysis: cached.explanation } : await this.ai.reviewUploadedQuestion(card, true)
    if (!reviewed.correctAnswer?.trim() || !reviewed.analysis?.trim()) throw new ConflictException('解答未完成，请重试')
    return this.prisma.$transaction(async tx => {
      await this.lockReceipt(tx, userId, operation, requestId)
      const replay = await this.replay(tx, userId, operation, requestId, fingerprint)
      if (replay) return replay as SolveView
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await this.ownedCandidate(userId, candidateId, tx)
      if (candidate.revision !== expectedRevision || candidate.batch.status === 'abandoned') throw new ConflictException('内容已更新，请重新加载')
      const completed = candidate.solution as SolveView | null
      const result = { candidateId, revision: expectedRevision, answer: completed?.answer ?? reviewed.correctAnswer, explanation: completed?.explanation ?? reviewed.analysis }
      const card = { ...(candidate.card as any), correctAnswer: result.answer, analysis: result.explanation }
      const saved = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: expectedRevision }, data: { solution: result, card } })
      if (saved.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      await this.fenceChangedContext(tx, userId, candidateId, candidate.card, card)
      await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint, result } })
      return result
    })
  }

  private async fenceChangedContext(tx: Prisma.TransactionClient, userId: number, candidateId: string, previous: unknown, current: UploadedWrongQuestionCard) {
    const old = previous as UploadedWrongQuestionCard
    if (old.correctAnswer !== current.correctAnswer || old.analysis !== current.analysis) {
      // Invalidate only in-flight model writes; preserve teaching version, requests and all history.
      await tx.photoStudySession.updateMany({ where: { userId, candidateId }, data: { revision: { increment: 1 } } })
    }
  }

  private async ownedCandidate(userId: number, id: string, tx: Prisma.TransactionClient | PrismaClient = this.prisma) {
    const candidate = await tx.photoStudyCandidate.findFirst({ where: { id, batch: { userId } }, include: { batch: true } })
    if (!candidate) throw new NotFoundException('题目不存在')
    return candidate
  }

  private card(candidate: { card: unknown; status: string }): UploadedWrongQuestionCard {
    const card = candidate.card as UploadedWrongQuestionCard
    if (!['ready', 'collected'].includes(candidate.status) || !card || typeof card.title !== 'string' || !card.title.trim() || !card.type || !Array.isArray(card.options)) throw new ConflictException('请先完成题目识别')
    return structuredClone(card)
  }

  private async replay(tx: Prisma.TransactionClient | PrismaClient, userId: number, operation: string, requestId: string, fingerprint: string) {
    const receipt = await tx.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation, requestId } } })
    if (receipt && receipt.fingerprint !== fingerprint) throw new ConflictException('请求编号已用于其他内容')
    return receipt?.result
  }

  private async lockReceipt(tx: Prisma.TransactionClient, userId: number, operation: string, requestId: string) {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`${userId}:${operation}:${requestId}`}, 0))`
  }
}
