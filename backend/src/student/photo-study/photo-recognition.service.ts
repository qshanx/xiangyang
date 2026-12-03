import { timePhotoPhase } from './photo-timing'
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { Prisma, PrismaClient } from '@prisma/client'
import { StudentWrongQuestionAiAnalysisService, type PhotoStudySourceRecognition, type UploadedWrongQuestionCard } from '../student-wrong-question-ai-analysis.service'
import { WrongQuestionAnalysisUnavailableError, wrongQuestionRequestError } from '../wrong-question-ai-errors'
import { PhotoStudyService } from './photo-study.service'
import { candidatePageIds, wholePageSource } from './photo-candidate-source'
import { cropRegions, mobileQuestionBands, validateLocatedQuestions, validateRegions } from './photo-regions'
import type { BatchView, CandidateView, EditableCard, Region } from './photo-study.types'
import { PhotoReferenceService, type PhotoReferenceBudget } from './photo-reference.service'
import { PHOTO_CHOICE_OPTIONS_ERROR, validPhotoChoiceOptions } from './photo-choice-options'
import { readablePhotoText as readable } from './photo-recognition-text'

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const validId = (value: string) => { if (!idPattern.test(value)) throw new BadRequestException('编号无效'); return value }
const validRevision = (value: number) => { if (!Number.isSafeInteger(value) || value < 1) throw new BadRequestException('版本号无效'); return value }
const usesPage = (candidate: { regions: unknown; source?: unknown }, pageId: string) => candidatePageIds(candidate).includes(pageId)
const completeCard = (card: UploadedWrongQuestionCard): boolean => {
  if (!readable(card.title) || !readable(card.correctAnswer) || (card.analysis && !readable(card.analysis)) || !Array.isArray(card.options)) return false
  if (!validPhotoChoiceOptions(card.options)) return false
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
const needsReferenceReview = (card: UploadedWrongQuestionCard, requireAnalysis = false): boolean => {
  const evidence = card.recognitionEvidence
  return evidence?.complete === true && Array.isArray(evidence.missing) && !evidence.missing.length && (!readable(card.correctAnswer) || requireAnalysis && !readable(card.analysis)) && completeQuestionWithoutReference(card)
}
const unresolvedReference = (error: unknown): boolean => error instanceof WrongQuestionAnalysisUnavailableError && error.message === '题面仍缺必要条件，请补拍或补录'
const unresolvedReferenceMessage = '参考答案无法确定，请补拍或补录'

@Injectable()
export class PhotoRecognitionService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly ai: StudentWrongQuestionAiAnalysisService,
    private readonly photos: PhotoStudyService,
    @Optional() private readonly references?: PhotoReferenceService,
  ) {}

  async locate(userId: number, pageId: string, expectedBatchRevision: number, mobileSolve = false): Promise<BatchView> {
    validId(pageId); validRevision(expectedBatchRevision)
    const page = await this.prisma.photoStudyPage.findFirst({ where: { id: pageId, batch: { userId } }, include: { batch: { include: { candidates: { where: { status: { not: 'superseded' } } } } } } })
    if (!page) throw new NotFoundException('图片不存在')
    this.assertLocatable(page.batch, pageId, expectedBatchRevision)
    return this.withModelBudget(userId, page.batchId, page.batch.contractVersion, async (signal, budget) => {
      const image = { mimeType: page.mimeType, data: Buffer.from(page.data) }
      const sourceFirst = page.batch.contractVersion >= 2 && !!this.references
      const useQuestionImage = mobileSolve && sourceFirst && ['solve', 'collect'].includes(page.batch.mode)
      const result: Awaited<ReturnType<StudentWrongQuestionAiAnalysisService['locateUploadedQuestionImage']>> = await timePhotoPhase('locate_model', () => sourceFirst ? (useQuestionImage ? this.ai.locatePhotoStudyQuestionSource(image, signal, true, budget?.deadlineAt) : this.ai.locatePhotoStudyQuestionSource(image, signal)) : this.ai.locateUploadedQuestionImage(image, signal, page.batch.contractVersion >= 2))
      const detected = result.map(item => ({ ...item, recognizedCard: item.source?.displayCard || item.recognizedCard }))
      const source = result.length === 1 ? result[0].source : undefined
      const questions = validateLocatedQuestions(detected, page)
      if (!questions.length) throw new BadRequestException('未定位到题目，请手动框选')
      const locatedRegions = useQuestionImage && result.every(item => !item.preserveBounds) && result.some(item => !item.numberedBand)
        ? mobileQuestionBands(questions, page, result.map(item => item.numberedBand === true))
        : questions
      const recognized = detected.length === 1 && detected[0].recognizedCard ? normalizeAnswerStatus(detected[0].recognizedCard) : undefined
      if (recognized?.type === 'multiple_choice' && /^[A-Z]{2,}$/i.test(recognized.correctAnswer?.trim() || '') && recognized.options.every(option => /^[A-Z]$/i.test(option.label))) {
        recognized.correctAnswer = recognized.correctAnswer.trim().toUpperCase().split('').join(',')
      }
      const sourceReady = source?.requiresReference && recognized?.recognitionEvidence?.complete === true && !recognized.recognitionEvidence.missing.length && completeQuestionWithoutReference(recognized)
      const ready = recognized && recognized.recognitionEvidence?.complete === true && completeCard(recognized)
      const recognizedData = recognized ? { status: sourceReady ? 'source_ready' : ready ? 'ready' : 'needs_review', rawCard: (source?.rawCard || recognized) as unknown as Prisma.InputJsonValue, card: recognized as unknown as Prisma.InputJsonValue,
        recognitionEvidence: recognized.recognitionEvidence as unknown as Prisma.InputJsonValue, error: ready || sourceReady ? null : recognized.recognitionEvidence?.missing.join('；') || '题面或参考答案不完整，请核对后重新识别' } : {}
      await this.prisma.$transaction(async tx => {
        // Revalidate the page and regions without transferring the original image a second time.
        const current = await tx.photoStudyPage.findFirst({
          where: { id: pageId, batch: { userId } },
          select: { id: true, batchId: true, width: true, height: true, batch: { select: {
            revision: true, status: true, candidates: { where: { status: { not: 'superseded' } }, select: { regions: true } },
          } } },
        })
        if (!current) throw new NotFoundException('图片不存在')
        this.assertLocatable(current.batch, pageId, expectedBatchRevision)
        if (current.batch.candidates.length + locatedRegions.length > 20) throw new BadRequestException('每批最多20道独立题，请保留本次草稿并手动核对')
        const checked = locatedRegions.map(regions => validateRegions(regions, [current]))
        const changed = await tx.photoStudyBatch.updateMany({ where: { id: current.batchId, userId, revision: expectedBatchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
        if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
        for (const regions of checked) {
          const candidate = await tx.photoStudyCandidate.create({ data: { batchId: current.batchId, regions: regions as unknown as Prisma.InputJsonValue, ...recognizedData } })
          if (sourceReady && source) await this.references!.createPending(tx, { userId, batchId: current.batchId, candidateId: candidate.id, source: { ...source, displayCard: recognized! }, regions, useQuestionImage }, budget)
        }
      })
      if (sourceReady) this.references!.wake()
      return this.photos.readBatch(userId, page.batchId)
    })
  }

  private assertLocatable(batch: { revision: number; status: string; candidates: Array<{ regions: unknown }> }, pageId: string, expectedRevision: number): void {
    if (batch.status !== 'draft') throw new ConflictException('批次已结束')
    if (batch.revision !== expectedRevision) throw new ConflictException('内容已更新，请重新加载')
    if (batch.candidates.some(candidate => usesPage(candidate, pageId))) throw new ConflictException('本页已有题目，请保留现有题目并手动框选新题')
  }

  async recognize(userId: number, candidateId: string, expectedRevision: number, mobileSolve = false): Promise<CandidateView> {
    validId(candidateId); validRevision(expectedRevision)
    const claimed = await this.prisma.$transaction(async tx => {
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { session: true, batch: { include: { pages: true } } } })
      if (!candidate) throw new NotFoundException('题目不存在')
      const source = wholePageSource(candidate)
      const pageRegions = candidate.regions as Region[]
      const evidence = candidate.recognitionEvidence as { complete?: boolean; missing?: string[] } | null
      const linkedCandidate = !!source && mobileSolve && candidate.batch.mode === 'collect' && candidate.batch.contractVersion === 2
        && candidate.batch.acquisitionStatus === 'ended' && evidence?.complete === true && evidence.missing?.length === 0
        && Array.isArray(pageRegions) && pageRegions.some(region => region.pageId !== source.pageId && region.role === 'material')
      if (source && !linkedCandidate) throw new ConflictException('整页题卡请核对原图和内容，或另行人工框选')
      if (candidate.batch.status !== 'draft' || (candidate.batch.contractVersion < 2 && !candidate.selected) || candidate.status === 'collected' || candidate.wrongQuestionId !== null || candidate.session) throw new ConflictException('题目已停用或已有学习记录')
      if (candidate.revision !== expectedRevision) throw new ConflictException('内容已更新，请重新加载')
      const regions = validateRegions(candidate.regions as Region[], candidate.batch.pages)
      const reference = await this.references?.readCurrent(userId, candidateId, tx)
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: expectedRevision, ...(candidate.batch.contractVersion < 2 ? { selected: true } : {}), status: { in: ['located', 'failed', 'source_ready', 'ready', 'needs_review'] }, wrongQuestionId: null, session: { is: null } }, data: {
        status: 'recognizing', verification: Prisma.DbNull, error: null, revision: { increment: 1 },
        ...(linkedCandidate ? { source: Prisma.DbNull, review: Prisma.DbNull, selected: true } : {}),
      } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: candidate.batch.revision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      await this.references?.cancel(tx, [candidateId])
      const storedCard = candidate.card && typeof candidate.card === 'object' && !Array.isArray(candidate.card) ? candidate.card as Record<string, unknown> : null
      // Source-first cards remain the saved student draft even when only the answer or subject changed.
      const useQuestionImage = mobileSolve && ['solve', 'collect'].includes(candidate.batch.mode)
      const editedCard = storedCard && (!Object.prototype.hasOwnProperty.call(storedCard, 'correctAnswer') || (useQuestionImage ? reference?.status === 'cancelled' : reference)) ? storedCard as EditableCard : null
      return { batchId: candidate.batchId, contractVersion: candidate.batch.contractVersion, useQuestionImage, batchRevision: candidate.batch.revision + 1, candidateRevision: candidate.revision + 1, editedCard,
        linkedAnswer: useQuestionImage && candidate.batch.mode === 'collect' && regions.some(region => region.role === 'answer') && typeof storedCard?.userAnswer === 'string' ? storedCard.userAnswer : '',
        regions, pages: candidate.batch.pages.map(page => ({ id: page.id, width: page.width, height: page.height, data: Buffer.from(page.data) })) }
    })
    let card: UploadedWrongQuestionCard
    // Keep only student-editable fields so a failed retry cannot replace them with image output
    // or make a later retry mistake the saved draft for a completed reference card.
    let editableRecovery: EditableCard | undefined = claimed.editedCard ? {
      title: claimed.editedCard.title, type: claimed.editedCard.type, subject: claimed.editedCard.subject,
      options: claimed.editedCard.options, userAnswer: claimed.editedCard.userAnswer,
    } : undefined
    let rawCard: UploadedWrongQuestionCard | undefined
    let reviewedAfterEdit = false
    try {
      const image = await timePhotoPhase('image_crop', () => cropRegions(claimed.regions, claimed.pages))
      if (claimed.contractVersion >= 2 && this.references && !claimed.editedCard) {
        return await this.withModelBudget(userId, claimed.batchId, claimed.contractVersion, async (signal, budget) => {
          const source = await timePhotoPhase('recognition_model', () => claimed.useQuestionImage ? this.ai.recognizePhotoStudyQuestionSource(image, signal, true) : this.ai.recognizePhotoStudyQuestionSource(image, signal))
          const displayCard = normalizeAnswerStatus(source.displayCard)
          // The answer linked by the page agent is the student's original work.
          if (claimed.linkedAnswer && displayCard.recognitionEvidence) {
            displayCard.userAnswer = claimed.linkedAnswer
            displayCard.recognitionEvidence = { ...displayCard.recognitionEvidence, answerStatus: 'readable' }
          }
          if (displayCard.type === 'multiple_choice' && /^[A-Z]{2,}$/i.test(displayCard.correctAnswer?.trim() || '') && displayCard.options.every(option => /^[A-Z]$/i.test(option.label))) {
            displayCard.correctAnswer = displayCard.correctAnswer.trim().toUpperCase().split('').join(',')
          }
          rawCard = source.rawCard
          const sourceReady = source.requiresReference && displayCard.recognitionEvidence?.complete === true && !displayCard.recognitionEvidence.missing.length && completeQuestionWithoutReference(displayCard)
          const ready = !source.requiresReference && displayCard.recognitionEvidence?.complete === true && completeCard(displayCard)
          return this.settleRecognition(userId, candidateId, claimed, { status: sourceReady ? 'source_ready' : ready ? 'ready' : 'needs_review', rawCard: source.rawCard as unknown as Prisma.InputJsonValue, card: displayCard as unknown as Prisma.InputJsonValue, recognitionEvidence: displayCard.recognitionEvidence as unknown as Prisma.InputJsonValue, error: sourceReady || ready ? null : displayCard.recognitionEvidence?.missing.join('；') || '题面或参考答案不完整，请核对后重新识别' }, { source: { ...source, displayCard }, budget })
        })
      }
      card = await this.withModelBudget(userId, claimed.batchId, claimed.contractVersion, signal => timePhotoPhase('recognition_model', () => this.ai.recognizePhotoStudyQuestionImage(image, signal, claimed.contractVersion >= 2)))
      card = normalizeAnswerStatus(card)
      rawCard = structuredClone(card)
      if (card.type === 'multiple_choice' && typeof card.correctAnswer === 'string' && /^[A-Z]{2,}$/i.test(card.correctAnswer.trim()) && card.options.every(option => /^[A-Z]$/i.test(option.label))) {
        card = { ...card, correctAnswer: card.correctAnswer.trim().toUpperCase().split('').join(',') }
      }
      if (editableRecovery) {
        const edited = editableRecovery
        const type = ({ single: 'single_choice', fill: 'fill_blank', essay: 'short_answer' } as Record<string, string>)[edited.type] || edited.type
        if (!['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'short_answer'].includes(type)) throw new BadRequestException('题型无效，请检查题卡')
        const needsReview = edited.title !== card.title || type !== card.type || JSON.stringify(edited.options) !== JSON.stringify(card.options)
        card = { ...card, ...edited, type: type as UploadedWrongQuestionCard['type'] }
        if (needsReview) {
          const reviewed = claimed.contractVersion >= 2 && this.ai.reviewPhotoStudyQuestion
            ? await this.withModelBudget(userId, claimed.batchId, claimed.contractVersion, signal => claimed.useQuestionImage ? this.ai.reviewPhotoStudyQuestion(card as UploadedWrongQuestionCard, signal, image) : this.ai.reviewPhotoStudyQuestion(card as UploadedWrongQuestionCard, signal))
            : await this.ai.reviewUploadedQuestion(card as UploadedWrongQuestionCard, true)
          card = { ...card, ...reviewed, recognitionEvidence: { complete: true, missing: [], answerStatus: card.recognitionEvidence?.answerStatus ?? 'unreadable', source: 'user' } }
          reviewedAfterEdit = true
        }
      }
      if (card.recognitionEvidence?.complete === false) return this.settleRecognition(userId, candidateId, claimed, { status: 'needs_review', rawCard: rawCard as unknown as Prisma.InputJsonValue, recognitionEvidence: card.recognitionEvidence as unknown as Prisma.InputJsonValue, card: card as unknown as Prisma.InputJsonValue, error: card.recognitionEvidence.missing.join('；') || '题面缺条件，请补拍或编辑' })
      if (!reviewedAfterEdit && needsReferenceReview(card, claimed.contractVersion >= 2)) {
        try {
          const reviewed = claimed.contractVersion >= 2 && this.ai.reviewPhotoStudyQuestion
            ? await this.withModelBudget(userId, claimed.batchId, claimed.contractVersion, signal => claimed.useQuestionImage ? this.ai.reviewPhotoStudyQuestion(card as UploadedWrongQuestionCard, signal, image) : this.ai.reviewPhotoStudyQuestion(card as UploadedWrongQuestionCard, signal))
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
      const diagnostic = wrongQuestionRequestError(error)
      const failureMessage = diagnostic.upstreamStatus === 401 || diagnostic.upstreamStatus === 403 || ['model_unconfigured', 'agent_route_unavailable'].includes(diagnostic.failure)
        ? '识别服务的模型配置未通过，请联系管理员检查；原图已保留'
        : diagnostic.upstreamStatus === 429 ? '识别服务繁忙，请稍后重试；原图已保留'
        : ['timeout', 'upstream_timeout', 'first_content_timeout'].includes(diagnostic.failure) ? '识别超时，原图已保留，请重试识别'
        : ['invalid_response', 'invalid_provider_response', 'invalid_gateway_response', 'empty_content', 'empty_response', 'budget_exceeded'].includes(diagnostic.failure)
          ? '模型没有返回完整题目，原图已保留，可重试识别或调整题框'
          : '识别失败，请重试'
      const message = error instanceof BadRequestException || error instanceof ConflictException || error instanceof WrongQuestionAnalysisUnavailableError && (/官方接口|未配置可用的图片模型|^拍题模型配置(?:或能力)?已改变|^拍题模型的图像与工具能力尚未验证/.test(error.message) || ['核对参考答案阶段：correctAnswer与options标签不匹配', '题面仍缺必要条件，请补拍或补录', PHOTO_CHOICE_OPTIONS_ERROR].includes(error.message))
        ? error.message : failureMessage
      return this.settleRecognition(userId, candidateId, claimed, { status: 'failed', ...(editableRecovery ? { card: editableRecovery as Prisma.InputJsonValue } : rawCard ? { card: rawCard as unknown as Prisma.InputJsonValue } : {}), ...(rawCard ? { rawCard: rawCard as unknown as Prisma.InputJsonValue, recognitionEvidence: rawCard.recognitionEvidence as unknown as Prisma.InputJsonValue } : {}), error: message })
    }
    return this.settleRecognition(userId, candidateId, claimed, { status: 'ready', rawCard: rawCard as unknown as Prisma.InputJsonValue, recognitionEvidence: card.recognitionEvidence as unknown as Prisma.InputJsonValue, card: card as unknown as Prisma.InputJsonValue, error: null })
  }

  private async withModelBudget<T>(userId: number, batchId: string, contractVersion: number, action: (signal?: AbortSignal, budget?: PhotoReferenceBudget) => Promise<T>): Promise<T> {
    if (this.references) return this.references.withBudget(userId, batchId, contractVersion, action)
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

  private async settleRecognition(userId: number, candidateId: string, claimed: { batchId: string; contractVersion: number; batchRevision: number; candidateRevision: number }, data: { status: 'source_ready' | 'ready' | 'failed' | 'needs_review'; rawCard?: Prisma.InputJsonValue; recognitionEvidence?: Prisma.InputJsonValue; card?: Prisma.InputJsonValue; error: string | null }, pending?: { source: PhotoStudySourceRecognition; budget?: PhotoReferenceBudget }): Promise<CandidateView> {
    try { return await this.finishRecognition(userId, candidateId, claimed, data, pending) }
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

  private async finishRecognition(userId: number, candidateId: string, claimed: { batchId: string; contractVersion: number; useQuestionImage?: boolean; batchRevision: number; candidateRevision: number }, data: { status: 'source_ready' | 'ready' | 'failed' | 'needs_review'; rawCard?: Prisma.InputJsonValue; recognitionEvidence?: Prisma.InputJsonValue; card?: Prisma.InputJsonValue; error: string | null }, pending?: { source: PhotoStudySourceRecognition; budget?: PhotoReferenceBudget }): Promise<CandidateView> {
    await this.prisma.$transaction(async tx => {
      if (pending?.budget && Date.now() >= pending.budget.deadlineAt) throw new ConflictException('单次识别超过45秒，原图已保留，请重试')
      if (pending?.source.agentBinding) await this.ai.assertPhotoSourceCurrent(pending.source, tx)
      if (pending?.budget && Date.now() >= pending.budget.deadlineAt) throw new ConflictException('单次识别超过45秒，原图已保留，请重试')
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, batchId: claimed.batchId, revision: claimed.candidateRevision, ...(claimed.contractVersion < 2 ? { selected: true } : {}), status: 'recognizing', wrongQuestionId: null, session: { is: null } }, data: { ...data, solution: Prisma.DbNull, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: claimed.batchId, userId, revision: claimed.batchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      if (pending && data.status === 'source_ready') {
        const candidate = await tx.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidateId } })
        await this.references!.createPending(tx, { userId, batchId: claimed.batchId, candidateId, source: pending.source, regions: candidate.regions as Region[], useQuestionImage: claimed.useQuestionImage }, pending.budget)
      } else if (data.status === 'ready') await this.references?.retireCancelled(tx, userId, candidateId)
      if (pending?.budget && Date.now() >= pending.budget.deadlineAt) throw new ConflictException('单次识别超过45秒，原图已保留，请重试')
    })
    if (pending && data.status === 'source_ready') this.references!.wake()
    const view = await this.photos.readBatch(userId, claimed.batchId)
    const candidate = view.candidates.find(candidate => candidate.id === candidateId)
    if (!candidate) throw new NotFoundException('题目不存在')
    return candidate
  }
}
