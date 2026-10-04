import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { Prisma, PrismaClient } from '@prisma/client'
import { StudentWrongQuestionAiAnalysisService, type UploadedWrongQuestionCard } from '../student-wrong-question-ai-analysis.service'
import { WrongQuestionAnalysisUnavailableError } from '../wrong-question-ai-errors'
import { PhotoStudyService } from './photo-study.service'
import { cropRegions, validateLocatedQuestions, validateRegions } from './photo-regions'
import type { BatchView, CandidateView, EditableCard, Region } from './photo-study.types'

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const validId = (value: string) => { if (!idPattern.test(value)) throw new BadRequestException('编号无效'); return value }
const validRevision = (value: number) => { if (!Number.isSafeInteger(value) || value < 1) throw new BadRequestException('版本号无效'); return value }
const usesPage = (candidate: { regions: unknown }, pageId: string) => Array.isArray(candidate.regions) && candidate.regions.some((region: any) => region?.pageId === pageId)
const placeholder = /^(?:待确认|待补充|未识别|无法识别|无法辨认|无法确定|未知|未填写|暂无解析|unknown|unreadable|n\/a)[\s。.!！?？]*$|^无法判断(?:[，,：:\s].*)?$/i
const readable = (value: unknown) => typeof value === 'string' && !!value.trim() && !placeholder.test(value.trim())
const completeCard = (card: UploadedWrongQuestionCard): boolean => {
  if (!readable(card.title) || !readable(card.correctAnswer) || (card.analysis && !readable(card.analysis)) || !Array.isArray(card.options)) return false
  if (['choice', 'single_choice', 'multiple_choice'].includes(card.type)) {
    if (card.options.length < 2 || card.options.some(option => !readable(option.label) || !readable(option.content))) return false
    const labels = card.correctAnswer.toUpperCase().split(/[,，、\s]+/).filter(Boolean)
    if (!labels.length || new Set(labels).size !== labels.length || (card.type !== 'multiple_choice' && labels.length !== 1) || labels.some(label => !card.options.some(option => option.label.toUpperCase() === label))) return false
  }
  return true
}
const completeQuestionWithoutReference = (card: UploadedWrongQuestionCard): boolean => completeCard({ ...card, correctAnswer: ['choice', 'single_choice', 'multiple_choice'].includes(card.type) ? card.options[0]?.label || '' : 'reference' })
const normalizeAnswerStatus = (card: UploadedWrongQuestionCard): UploadedWrongQuestionCard => {
  const evidence = card.recognitionEvidence
  if (card.type !== 'fill_blank' || evidence?.complete !== true || !Array.isArray(evidence.missing) || evidence.missing.length || evidence.answerStatus !== 'not_provided' || readable(card.userAnswer)) return card
  return { ...card, recognitionEvidence: { ...evidence, answerStatus: 'blank' } }
}
const needsReferenceReview = (card: UploadedWrongQuestionCard): boolean => {
  const evidence = card.recognitionEvidence
  return evidence?.complete === true && Array.isArray(evidence.missing) && !evidence.missing.length && !readable(card.correctAnswer) && completeQuestionWithoutReference(card)
}
const unresolvedReference = (error: unknown): boolean => error instanceof WrongQuestionAnalysisUnavailableError && error.message === '题面仍缺必要条件，请补拍或补录'
const unresolvedReferenceMessage = '参考答案无法确定，请补拍或补录'

@Injectable()
export class PhotoRecognitionService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly ai: StudentWrongQuestionAiAnalysisService,
    private readonly photos: PhotoStudyService,
  ) {}

  async locate(userId: number, pageId: string, expectedBatchRevision: number): Promise<BatchView> {
    validId(pageId); validRevision(expectedBatchRevision)
    const page = await this.prisma.photoStudyPage.findFirst({ where: { id: pageId, batch: { userId } }, include: { batch: { include: { candidates: { where: { status: { not: 'superseded' } } } } } } })
    if (!page) throw new NotFoundException('图片不存在')
    this.assertLocatable(page.batch, pageId, expectedBatchRevision)
    const detected = await this.withModelBudget(userId, page.batchId, page.batch.contractVersion, signal => this.ai.locateUploadedQuestionImage({ mimeType: page.mimeType, data: Buffer.from(page.data) }, signal))
    const questions = validateLocatedQuestions(detected, page)
    if (!questions.length) throw new BadRequestException('未定位到题目，请手动框选')
    // A sole question can use its entire uploaded page, preserving conditions and handwriting outside an imprecise model box.
    const locatedRegions = questions.length === 1 ? [[{ pageId, rect: { x: 0, y: 0, width: page.width, height: page.height } }]] : questions
    await this.prisma.$transaction(async tx => {
      const current = await tx.photoStudyPage.findFirst({ where: { id: pageId, batch: { userId } }, include: { batch: { include: { candidates: { where: { status: { not: 'superseded' } } } } } } })
      if (!current) throw new NotFoundException('图片不存在')
      this.assertLocatable(current.batch, pageId, expectedBatchRevision)
      if (current.batch.candidates.length + locatedRegions.length > 20) throw new BadRequestException('每批最多20道独立题，请保留本次草稿并手动核对')
      const checked = locatedRegions.map(regions => validateRegions(regions, [current]))
      const changed = await tx.photoStudyBatch.updateMany({ where: { id: current.batchId, userId, revision: expectedBatchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      await tx.photoStudyCandidate.createMany({ data: checked.map(regions => ({ batchId: current.batchId, regions: regions as unknown as Prisma.InputJsonValue })) })
    })
    return this.photos.readBatch(userId, page.batchId)
  }

  private assertLocatable(batch: { revision: number; status: string; candidates: Array<{ regions: unknown }> }, pageId: string, expectedRevision: number): void {
    if (batch.status !== 'draft') throw new ConflictException('批次已结束')
    if (batch.revision !== expectedRevision) throw new ConflictException('内容已更新，请重新加载')
    if (batch.candidates.some(candidate => usesPage(candidate, pageId))) throw new ConflictException('本页已有题目，请保留现有题目并手动框选新题')
  }

  async recognize(userId: number, candidateId: string, expectedRevision: number): Promise<CandidateView> {
    validId(candidateId); validRevision(expectedRevision)
    const claimed = await this.prisma.$transaction(async tx => {
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { session: true, batch: { include: { pages: true } } } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (candidate.batch.status !== 'draft' || (candidate.batch.contractVersion < 2 && !candidate.selected) || candidate.status === 'collected' || candidate.wrongQuestionId !== null || candidate.session) throw new ConflictException('题目已停用或已有学习记录')
      if (candidate.revision !== expectedRevision) throw new ConflictException('内容已更新，请重新加载')
      const regions = validateRegions(candidate.regions as Region[], candidate.batch.pages)
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: expectedRevision, ...(candidate.batch.contractVersion < 2 ? { selected: true } : {}), status: { in: ['located', 'failed', 'ready', 'needs_review'] }, wrongQuestionId: null, session: { is: null } }, data: { status: 'recognizing', verification: Prisma.DbNull, error: null, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: candidate.batch.revision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const storedCard = candidate.card && typeof candidate.card === 'object' && !Array.isArray(candidate.card) ? candidate.card as Record<string, unknown> : null
      const editedCard = storedCard && !Object.prototype.hasOwnProperty.call(storedCard, 'correctAnswer') ? storedCard as EditableCard : null
      return { batchId: candidate.batchId, contractVersion: candidate.batch.contractVersion, batchRevision: candidate.batch.revision + 1, candidateRevision: candidate.revision + 1, editedCard,
        regions, pages: candidate.batch.pages.map(page => ({ id: page.id, width: page.width, height: page.height, data: Buffer.from(page.data) })) }
    })
    let card: UploadedWrongQuestionCard
    let editableRecovery: EditableCard | undefined
    let rawCard: UploadedWrongQuestionCard | undefined
    let reviewedAfterEdit = false
    try {
      const image = await cropRegions(claimed.regions, claimed.pages)
      card = await this.withModelBudget(userId, claimed.batchId, claimed.contractVersion, signal => this.ai.recognizePhotoStudyQuestionImage(image, signal))
      card = normalizeAnswerStatus(card)
      rawCard = structuredClone(card)
      if (card.type === 'multiple_choice' && typeof card.correctAnswer === 'string' && /^[A-Z]{2,}$/i.test(card.correctAnswer.trim()) && card.options.every(option => /^[A-Z]$/i.test(option.label))) {
        card = { ...card, correctAnswer: card.correctAnswer.trim().toUpperCase().split('').join(',') }
      }
      if (claimed.editedCard) {
        const edited = claimed.editedCard
        const type = ({ single: 'single_choice', fill: 'fill_blank', essay: 'short_answer' } as Record<string, string>)[edited.type] || edited.type
        if (!['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'short_answer'].includes(type)) throw new BadRequestException('题型无效，请检查题卡')
        const needsReview = edited.title !== card.title || type !== card.type || JSON.stringify(edited.options) !== JSON.stringify(card.options)
        card = { ...card, ...edited, type: type as UploadedWrongQuestionCard['type'] }
        if (needsReview) {
          const reviewed = claimed.contractVersion >= 2 && this.ai.reviewPhotoStudyQuestion
            ? await this.withModelBudget(userId, claimed.batchId, claimed.contractVersion, signal => this.ai.reviewPhotoStudyQuestion(card as UploadedWrongQuestionCard, signal))
            : await this.ai.reviewUploadedQuestion(card as UploadedWrongQuestionCard, true)
          card = { ...card, ...reviewed, recognitionEvidence: { complete: true, missing: [], answerStatus: card.recognitionEvidence?.answerStatus ?? 'unreadable', source: 'user' } }
          reviewedAfterEdit = true
        }
      }
      if (card.recognitionEvidence?.complete === false) return this.settleRecognition(userId, candidateId, claimed, { status: 'needs_review', rawCard: rawCard as unknown as Prisma.InputJsonValue, recognitionEvidence: card.recognitionEvidence as unknown as Prisma.InputJsonValue, card: card as unknown as Prisma.InputJsonValue, error: card.recognitionEvidence.missing.join('；') || '题面缺条件，请补拍或编辑' })
      if (!reviewedAfterEdit && needsReferenceReview(card)) {
        try {
          const reviewed = claimed.contractVersion >= 2 && this.ai.reviewPhotoStudyQuestion
            ? await this.withModelBudget(userId, claimed.batchId, claimed.contractVersion, signal => this.ai.reviewPhotoStudyQuestion(card as UploadedWrongQuestionCard, signal))
            : await this.ai.reviewUploadedQuestion(card as UploadedWrongQuestionCard, true)
          card = { ...card, ...reviewed }
        } catch (error) {
          if (!unresolvedReference(error)) throw error
          const recognitionEvidence = { ...card.recognitionEvidence!, complete: false, missing: [unresolvedReferenceMessage] }
          return this.settleRecognition(userId, candidateId, claimed, { status: 'needs_review', rawCard: rawCard as unknown as Prisma.InputJsonValue, recognitionEvidence: recognitionEvidence as unknown as Prisma.InputJsonValue, card: { ...card, recognitionEvidence } as unknown as Prisma.InputJsonValue, error: unresolvedReferenceMessage })
        }
      }
      if (!completeCard(card)) {
        editableRecovery = { title: card.title, type: card.type, subject: card.subject, options: card.options, userAnswer: card.userAnswer }
        throw new BadRequestException(['choice', 'single_choice', 'multiple_choice'].includes(card.type) ? '题卡校验阶段：options或correctAnswer不完整或标签不匹配，请核对选项及参考答案' : '题卡校验阶段：title或correctAnswer缺失，请补题干后重新识别')
      }
    } catch (error) {
      const message = error instanceof BadRequestException || error instanceof ConflictException || error instanceof WrongQuestionAnalysisUnavailableError && (/官方接口|未配置可用的图片模型/.test(error.message) || ['核对参考答案阶段：correctAnswer与options标签不匹配', '题面仍缺必要条件，请补拍或补录'].includes(error.message))
        ? error.message : '识别失败，请重试'
      return this.settleRecognition(userId, candidateId, claimed, { status: 'failed', ...(editableRecovery ? { card: editableRecovery as Prisma.InputJsonValue } : rawCard ? { card: rawCard as unknown as Prisma.InputJsonValue } : {}), ...(rawCard ? { rawCard: rawCard as unknown as Prisma.InputJsonValue, recognitionEvidence: rawCard.recognitionEvidence as unknown as Prisma.InputJsonValue } : {}), error: message })
    }
    return this.settleRecognition(userId, candidateId, claimed, { status: 'ready', rawCard: rawCard as unknown as Prisma.InputJsonValue, recognitionEvidence: card.recognitionEvidence as unknown as Prisma.InputJsonValue, card: card as unknown as Prisma.InputJsonValue, error: null })
  }

  private async withModelBudget<T>(userId: number, batchId: string, contractVersion: number, action: (signal?: AbortSignal) => Promise<T>): Promise<T> {
    if (contractVersion < 2 || contractVersion === undefined) return action()
    const operation = `batch:model:${batchId}`, requestId = 'budget', token = randomUUID()
    const now = Date.now()
    const budget = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`${userId}:${operation}`}, 0))`
      const where = { userId_operation_requestId: { userId, operation, requestId } }
      const receipt = await tx.photoStudyReceipt.findUnique({ where })
      const state = receipt?.result as { startedAt: number; busyUntil?: number } | undefined
      if (state?.busyUntil && state.busyUntil > now) throw new ConflictException('本批次正在识别，请等待当前题目完成')
      const startedAt = state?.startedAt ?? now
      if (now - startedAt >= 600_000) throw new ConflictException('整批识别已达到10分钟预算，已完成结果已保留；请重新开始识别以继续')
      const result = { startedAt, busyUntil: now + 45_000, token }
      if (receipt) await tx.photoStudyReceipt.update({ where, data: { result } })
      else await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint: 'model-budget', result } })
      return result
    })
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(new ConflictException('单次识别超过45秒，已完成结果已保留，请重试')), 45_000)
    try { return await action(abort.signal) }
    catch (error) { if (abort.signal.aborted) throw abort.signal.reason; throw error }
    finally {
      clearTimeout(timer)
      await this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`${userId}:${operation}`}, 0))`
        const where = { userId_operation_requestId: { userId, operation, requestId } }
        const receipt = await tx.photoStudyReceipt.findUnique({ where })
        if ((receipt?.result as any)?.token === token) await tx.photoStudyReceipt.update({ where, data: { result: { startedAt: budget.startedAt } } })
      })
    }
  }

  private async settleRecognition(userId: number, candidateId: string, claimed: { batchId: string; contractVersion: number; batchRevision: number; candidateRevision: number }, data: { status: 'ready' | 'failed' | 'needs_review'; rawCard?: Prisma.InputJsonValue; recognitionEvidence?: Prisma.InputJsonValue; card?: Prisma.InputJsonValue; error: string | null }): Promise<CandidateView> {
    try { return await this.finishRecognition(userId, candidateId, claimed, data) }
    catch (error) {
      if (error instanceof ConflictException) await this.releaseStaleRecognition(userId, candidateId, claimed)
      throw error
    }
  }

  private async releaseStaleRecognition(userId: number, candidateId: string, claimed: { batchId: string; candidateRevision: number }): Promise<void> {
    try {
      await this.prisma.$transaction(async tx => {
        const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batchId: claimed.batchId, batch: { userId } }, include: { batch: true, session: true } })
        if (!candidate || candidate.batch.status !== 'draft' || candidate.revision !== claimed.candidateRevision || candidate.status !== 'recognizing' || (candidate.batch.contractVersion < 2 && !candidate.selected) || candidate.wrongQuestionId !== null || candidate.session) return
        const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: claimed.candidateRevision, status: 'recognizing', ...(candidate.batch.contractVersion < 2 ? { selected: true } : {}), wrongQuestionId: null, session: { is: null } }, data: { status: 'failed', error: '内容已更新，请重试识别', revision: { increment: 1 } } })
        if (changed.count !== 1) throw new ConflictException('内容已更新')
        const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: claimed.batchId, userId, revision: candidate.batch.revision, status: 'draft' }, data: { revision: { increment: 1 } } })
        if (batchChanged.count !== 1) throw new ConflictException('内容已更新')
      })
    } catch { /* A competing edit owns the newer state. */ }
  }

  private async finishRecognition(userId: number, candidateId: string, claimed: { batchId: string; contractVersion: number; batchRevision: number; candidateRevision: number }, data: { status: 'ready' | 'failed' | 'needs_review'; rawCard?: Prisma.InputJsonValue; recognitionEvidence?: Prisma.InputJsonValue; card?: Prisma.InputJsonValue; error: string | null }): Promise<CandidateView> {
    await this.prisma.$transaction(async tx => {
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, batchId: claimed.batchId, revision: claimed.candidateRevision, ...(claimed.contractVersion < 2 ? { selected: true } : {}), status: 'recognizing', wrongQuestionId: null, session: { is: null } }, data: { ...data, solution: Prisma.DbNull, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: claimed.batchId, userId, revision: claimed.batchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新加载')
    })
    const view = await this.photos.readBatch(userId, claimed.batchId)
    const candidate = view.candidates.find(candidate => candidate.id === candidateId)
    if (!candidate) throw new NotFoundException('题目不存在')
    return candidate
  }
}
