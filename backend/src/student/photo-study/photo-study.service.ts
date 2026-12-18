import { timePhotoPhase } from './photo-timing'
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { Prisma, PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import { StudentUploadedWrongQuestionService } from '../student-uploaded-wrong-question.service'
import { sourceImageData, MAX_SOURCE_IMAGE_BYTES, MAX_SOURCE_IMAGE_PIXELS } from '../wrong-question-source-image'
import { StudentNotebooksService } from '../notebooks/student-notebooks.service'
import type { BatchView, BatchViewState, CandidatePatch, CollectionStyle, EditableCard, PhotoMode, QuestionVerification, Region, StructureCommand } from './photo-study.types'
import { PHOTO_COLLECTION_OWNER, type PhotoCollectionOwner } from '../../learning-core/correction/public/v1'
import { validateRegions } from './photo-regions'
import { newCoaching, uploadedQuestionContext } from '../question-coaching/question-coaching.service'
import { recordAiCall, type CallObservation } from '../../ai-models/ai-call-metrics'
import { clientLatency } from '../wrong-question-latency'
import { PhotoReferenceService, type PhotoReferenceBinding } from './photo-reference.service'
import { PHOTO_CHOICE_ANSWER_ERROR, PHOTO_CHOICE_OPTIONS_ERROR, PHOTO_INITIAL_CHOICE_ANSWER_ERROR, invalidPhotoChoiceReference, validPhotoChoiceAnswer, validPhotoChoiceOptions } from './photo-choice-options'
import { candidatePageIds, photoCandidateImage, needsRecordedAnswerReview, photoPageAgentView, photoUserEdited, wholePageResolved, wholePageReview, wholePageSource, wholePageTeachingBatch } from './photo-candidate-source'
import { decodePhotoReviewCommand, type PhotoReviewCommand, type PhotoSavedQuestion, type PhotoSavedResult, type WholePageReview } from './photo-agent-contract'

const batchInclude = { pages: { select: { id: true, order: true, width: true, height: true, agentState: true }, orderBy: { order: 'asc' as const } }, candidates: { where: { status: { not: 'superseded' } }, select: { id: true, revision: true, regions: true, source: true, review: true, selected: true, status: true, card: true, wrongQuestionId: true, error: true, verification: true, rawCard: true, recognitionEvidence: true, lineage: true, displayOrder: true, session: { select: { id: true } }, savedQuestion: { select: { candidateId: true } } }, orderBy: { id: 'asc' as const } } }
const recordedAnswerInclude = {
  batch: { include: { pages: { select: { id: true, agentState: true } } } },
  savedQuestion: { select: { userId: true } },
  session: { select: { id: true, userId: true } },
} as const
type RecordedAnswer = Prisma.PhotoStudyCandidateGetPayload<{ include: typeof recordedAnswerInclude }>
const reviewCorrectedAnswer = '请先核对纠正后的题目并确认录入'
const modes = new Set(['solve', 'teacher', 'collect'])
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const validId = (id: unknown) => { if (typeof id !== 'string' || !idPattern.test(id)) throw new BadRequestException('编号无效'); return id }
const validRequestId = (id: unknown) => { if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) throw new BadRequestException('requestId 无效'); return id }
const solverFields = (card: Record<string, unknown>) => ({ title: card.title, type: card.type, options: Array.isArray(card.options) ? card.options.map(option => ({ label: option.label, content: option.content })) : card.options })
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

function isWholePageTeachingCandidate(candidate: { source: unknown; batch: { mode: string; contractVersion: number } }) {
  return wholePageTeachingBatch(candidate.batch) && !!wholePageSource(candidate)
}

// Explicit collection permits study of a complete whole-page question even without a grading verdict.
function canStudyRecordedPageQuestion(candidate: { source: unknown; status: string; recognitionEvidence: unknown; savedQuestion: { userId: number } | null; batch: { contractVersion: number } }, userId: number) {
  const evidence = candidate.recognitionEvidence as { complete?: boolean; missing?: unknown[] } | null
  return candidate.batch.contractVersion === 3 && candidate.status === 'collected' && candidate.savedQuestion?.userId === userId
    && !!wholePageSource(candidate) && evidence?.complete === true && Array.isArray(evidence.missing) && evidence.missing.length === 0
}

function pendingModelChoiceReview(card: EditableCard | null, review: WholePageReview | null | undefined): WholePageReview | null {
  if (!card || !validPhotoChoiceOptions(card.options) || review?.decision !== 'pending' || !review.model || typeof review.current?.correctAnswer !== 'string') return null
  if (review.current.correctAnswer !== review.model.correctAnswer || review.current.analysis !== review.model.analysis || !invalidPhotoChoiceReference(card, review.current)) return null
  return { ...review, current: { verdict: 'pending', correctAnswer: '', analysis: '' } }
}

function photoChoiceReferenceView<T>(result: T): T {
  if (!result || typeof result !== 'object') return result
  const batch = result as Partial<BatchView>
  if (batch.mode !== 'collect' || !Array.isArray(batch.pages) || !Array.isArray(batch.candidates)) return result
  const candidates = batch.candidates.map(candidate => {
    if (candidate.source?.kind !== 'whole_page' || candidate.wrongQuestionId != null) return candidate
    const review = pendingModelChoiceReview(candidate.card, candidate.review)
    if (!review) return candidate
    const projected = { ...candidate, review, status: candidate.status === 'ready' ? 'needs_review' as const : candidate.status, error: candidate.error || PHOTO_INITIAL_CHOICE_ANSWER_ERROR }
    if (projected.referenceAnswer?.value === candidate.review?.current.correctAnswer) delete projected.referenceAnswer
    return projected
  })
  return { ...result, candidates }
}

@Injectable()
export class PhotoStudyService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient, private readonly notebooks: StudentNotebooksService, @Inject(PHOTO_COLLECTION_OWNER) private readonly collectionOwner: PhotoCollectionOwner, @Optional() private readonly uploads?: StudentUploadedWrongQuestionService, @Optional() private readonly references?: PhotoReferenceService) {}

  recordConversationLatency(row: CallObservation) { void recordAiCall(this.prisma, row) }

  async recordClientLatency(userId: number, sessionId: string, kind: 'map' | 'chat', body: unknown) {
    const data = clientLatency(body)
    if (!await this.prisma.photoStudySession.findFirst({ where: { id: validId(sessionId), userId }, select: { id: true } })) throw new NotFoundException('学习会话不存在')
    this.recordConversationLatency({ operation: `photo_client_${kind}`, modelCode: String(data.messageKind), provider: 'internal', route: 'provider_default', streaming: Boolean(data.streaming),
      outcome: data.outcome === 'success' ? 'success' : data.outcome === 'cancelled' ? 'cancelled' : 'failed', elapsedMs: Number(data.elapsedMs), firstContentMs: data.firstContentMs as number | null, details: { ...data, sessionId } })
    return { accepted: true }
  }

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
      const image = await photoCandidateImage(candidate, candidate.batch.pages)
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

  async startTeaching(userId: number, candidateId: string, requestId: string, expectedRevision?: number, expectedBatchRevision?: number, useRecognizedSource = false): Promise<{ sessionId: string; wrongQuestionId: number | null }> {
    validId(candidateId); validRequestId(requestId)
    let binding: PhotoReferenceBinding | undefined
    // Replay remains authoritative; never hold its transaction while a model is running.
    const replay = this.references && await this.prisma.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation: 'teacher:start', requestId } } })
    if (this.references && !replay) {
      const candidate = await this.prisma.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { batch: true, session: true, savedQuestion: true } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (!candidate.session && candidate.batch.contractVersion >= 2) {
        if (candidate.revision !== expectedRevision || candidate.batch.revision !== expectedBatchRevision || candidate.batch.acquisitionStatus !== 'ended') throw new ConflictException('内容已更新，请重新核对')
        this.requireTeachingSource(candidate, userId, useRecognizedSource)
        if (!wholePageSource(candidate)) binding = await this.references.waitForReference(userId, candidateId)
      }
    }
    return this.receipt(userId, 'teacher:start', requestId, digest({ candidateId, expectedRevision, expectedBatchRevision, ...(useRecognizedSource ? { useRecognizedSource } : {}) }), async tx => {
      // Lock the same row saveCandidate updates, then read its latest committed revision.
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { session: true, batch: true, savedQuestion: true } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (candidate.savedQuestion && candidate.savedQuestion.userId !== userId) throw new NotFoundException('题目不存在')
      if (useRecognizedSource && candidate.batch.contractVersion < 2) throw new ConflictException('请重新上传题图后开始学习')
      if (candidate.status === 'superseded') throw new ConflictException({ message: '题目已有后继版本，请返回本次上传核对', recovery: { batchId: candidate.batchId } })
      if (candidate.batch.contractVersion >= 2) {
        if ((!candidate.session && candidate.revision !== expectedRevision) || (candidate.session && expectedRevision !== candidate.revision && expectedRevision !== candidate.revision - 1) || (candidate.batch.revision !== expectedBatchRevision && (!candidate.session || candidate.batch.revision - 1 !== expectedBatchRevision))) throw new ConflictException('内容已更新，请重新核对')
        if (candidate.batch.acquisitionStatus !== 'ended') throw new ConflictException('请先结束采集')
        this.requireTeachingSource(candidate, userId, useRecognizedSource)
        if ((candidate.recognitionEvidence as any)?.complete === false) throw new ConflictException('题面仍缺条件，请补拍或有来源地编辑补录')
      }
      if (candidate.session) return { sessionId: candidate.session.id, wrongQuestionId: candidate.wrongQuestionId }
      if (this.references && candidate.batch.contractVersion >= 2) {
        await tx.$queryRaw`SELECT id FROM "photo_study_batches" WHERE id = ${candidate.batchId}::uuid FOR UPDATE`
        const batch = await tx.photoStudyBatch.findUniqueOrThrow({ where: { id: candidate.batchId } })
        if (batch.revision !== candidate.batch.revision || (batch.status === 'abandoned' && !candidate.savedQuestion)) throw new ConflictException('内容已更新，请重新核对')
      }
      const pageReview = wholePageReview(candidate)
      const pageSource = isWholePageTeachingCandidate(candidate) ? wholePageSource(candidate) : null
      const recordedPageQuestion = canStudyRecordedPageQuestion(candidate, userId)
      if (pageSource) {
        const page = await tx.photoStudyPage.findFirst({ where: { id: pageSource.pageId, batchId: candidate.batchId }, select: { agentState: true } })
        const run = photoPageAgentView(page?.agentState)
        if (!run || run.status === 'running' || !run.visibleCandidateIds?.includes(candidate.id)) throw new ConflictException('请等待整页识别完成，或重新选择题目')
      }
      if (pageReview && (pageReview.decision === 'excluded' || (pageReview.decision === 'pending' && !pageSource && !recordedPageQuestion))) throw new ConflictException('请先核对题目后再学习')
      const recordedReview = candidate.batch.mode === 'collect' && candidate.savedQuestion && candidate.wrongQuestionId == null
        ? pendingModelChoiceReview(this.editableCard(candidate.card), pageReview)
        : null
      const reference = pageReview ? (recordedReview || pageReview).current : await this.references?.requireReady(tx, candidate, binding)
      const storedCard = candidate.card as any
      const card = { ...storedCard, ...reference }
      // Read the stored reference before projecting away any invalid model answer.
      const recordedWithoutReference = recordedPageQuestion && pageReview?.decision === 'pending' && pageReview.current.verdict === 'pending'
        && pageReview.current.correctAnswer === '' && pageReview.current.analysis === ''
        && storedCard?.correctAnswer === '' && storedCard.analysis === ''
      const canStudyWithoutReference = !!pageSource || recordedWithoutReference
      if (recordedWithoutReference) this.requireValidStudyCard(card)
      if (pageSource && (!card.correctAnswer?.trim() || !card.analysis?.trim() || !validPhotoChoiceAnswer(card, card.correctAnswer))) {
        card.correctAnswer = ''
        card.analysis = ''
      }
      if (!canStudyWithoutReference && (!card?.title || !card.type || typeof card.correctAnswer !== 'string' || !card.correctAnswer.trim() || !Array.isArray(card.options))) throw new BadRequestException('题卡不完整，请重新识别')
      if (!canStudyWithoutReference && candidate.batch.contractVersion >= 2 && (typeof card.analysis !== 'string' || !card.analysis.trim())) throw new BadRequestException('参考解析不完整，请重新识别')
      if (candidate.wrongQuestionId || candidate.savedQuestion) {
        if ((candidate.batch.contractVersion < 2 && candidate.batch.collectionStyle !== 'manual_single') || (candidate.batch.status === 'abandoned' && !candidate.savedQuestion) || (candidate.batch.contractVersion < 2 && !candidate.selected) || candidate.status !== 'collected') throw new ConflictException('题目已收录，请从错题本继续学习')
        const session = await tx.photoStudySession.create({ data: { userId, candidateId, coachingState: newCoaching([uploadedQuestionContext(card)]) as any } })
        return { sessionId: session.id, wrongQuestionId: candidate.wrongQuestionId }
      }
      if (candidate.batch.status !== 'draft' || (candidate.batch.contractVersion < 2 && !candidate.selected) || (candidate.status !== 'ready' && !(candidate.status === 'source_ready' && reference) && !pageSource)) throw new ConflictException('请先完成题目识别')
      const claim = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: candidate.revision, status: candidate.status, session: { is: null } }, data: { ...(reference || pageSource ? { card, status: 'ready' } : {}), revision: { increment: 1 } } })
      if (claim.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const batchClaim = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: candidate.batch.revision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchClaim.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const session = await tx.photoStudySession.create({ data: { userId, candidateId, coachingState: newCoaching([uploadedQuestionContext(card)]) as any } })
      return { sessionId: session.id, wrongQuestionId: candidate.wrongQuestionId }
    })
  }

  private requireTeachingSource(candidate: {
    card: unknown; verification: unknown; source: unknown; status: string; recognitionEvidence: unknown
    session: unknown; savedQuestion: { userId: number } | null; batch: { mode: string; contractVersion: number }
    lineage: unknown
  }, userId: number, useRecognizedSource: boolean): void {
    if (needsRecordedAnswerReview(candidate, candidate.batch)) throw new ConflictException(reviewCorrectedAnswer)
    if (canStudyRecordedPageQuestion(candidate, userId)) return
    const evidence = candidate.recognitionEvidence as { complete?: boolean; missing?: unknown[] } | null
    const recognized = (isWholePageTeachingCandidate(candidate) ? ['ready', 'needs_review'].includes(candidate.status) : !wholePageSource(candidate) && ['ready', 'source_ready'].includes(candidate.status)) && evidence?.complete === true
      && Array.isArray(evidence.missing) && !evidence.missing.length
    if (recognized && (candidate.session || useRecognizedSource && candidate.batch.mode === 'teacher')) {
      if (!candidate.session) this.requireValidStudyCard(candidate.card)
      return
    }
    if (useRecognizedSource && !candidate.session) throw new ConflictException('题面尚未完整识别，请补拍或重新识别')
    this.requireVerified(candidate.card, candidate.verification)
  }

  private requireValidStudyCard(card: unknown): void {
    const question = card as EditableCard | null
    if (!question || typeof question.title !== 'string' || !question.title.trim() || !question.type || !Array.isArray(question.options)) throw new BadRequestException('题干不完整，请编辑题面')
    if (!validPhotoChoiceOptions(question.options)) throw new BadRequestException(PHOTO_CHOICE_OPTIONS_ERROR)
    if (['choice', 'single_choice', 'multiple_choice', 'multi_choice'].includes(question.type) && (question.options.length < 2 || question.options.some(option => !option.label.trim() || !option.content.trim()))) throw new BadRequestException('选项不完整，请编辑题面')
  }

  private requireVerified(card: unknown, value: unknown): void {
    this.requireValidStudyCard(card)
    const verification = value as QuestionVerification | null
    if (!verification?.complete || !verification.structureConfirmed || verification.missing.length) throw new ConflictException('请核对完整题面和结构后再开始学习')
  }

  async verifyCandidate(userId: number, candidateId: string, verification: QuestionVerification, expectedRevision: number, expectedBatchRevision: number, requestId: string): Promise<BatchView> {
    validId(candidateId)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || !Number.isSafeInteger(expectedBatchRevision) || expectedBatchRevision < 1) throw new BadRequestException('版本号无效')
    if (!verification || typeof verification.complete !== 'boolean' || typeof verification.structureConfirmed !== 'boolean' || !Array.isArray(verification.missing) || verification.missing.some(value => typeof value !== 'string' || value.length > 500) || !['readable', 'blank', 'not_provided', 'unreadable', 'partial'].includes(verification.answerStatus) || !['image', 'user'].includes(verification.source)) throw new BadRequestException('核对内容无效')
    return this.receipt(userId, `candidate:verify:${candidateId}`, requestId, digest({ verification, expectedRevision, expectedBatchRevision }), async tx => {
      await tx.$queryRaw`SELECT id FROM photo_study_candidates WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { batch: true, session: true } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (wholePageSource(candidate)) throw new ConflictException('请使用整页题目核对入口')
      if (candidate.batch.acquisitionStatus !== 'ended' || candidate.batch.status !== 'draft' || !['ready', 'source_ready'].includes(candidate.status) || candidate.session || candidate.wrongQuestionId) throw new ConflictException('请先结束采集并完成识别')
      if (verification.complete) {
        this.requireVerified(candidate.card, verification)
        if ((candidate.recognitionEvidence as any)?.complete === false) throw new ConflictException('题面仍缺条件，请补拍或有来源地编辑补录')
      }
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: expectedRevision, status: candidate.status }, data: { verification: verification as unknown as Prisma.InputJsonValue, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新核对')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: expectedBatchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新核对')
      return this.view(await this.owned(userId, candidate.batchId, tx))
    })
  }

  async reviewWholePageCandidate(userId: number, candidateId: string, value: PhotoReviewCommand): Promise<BatchView> {
    validId(candidateId)
    const command = decodePhotoReviewCommand(value)
    if (!command) throw new BadRequestException('请补全题面、原作答、参考答案及核对决定')
    return this.receipt(userId, `candidate:review:${candidateId}`, command.requestId, digest(command), async tx => {
      await tx.$queryRaw`SELECT id FROM photo_study_candidates WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { batch: true, session: true } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (needsRecordedAnswerReview(candidate, candidate.batch)) throw new ConflictException(reviewCorrectedAnswer)
      const original = wholePageReview(candidate)
      if (!original || candidate.batch.mode !== 'collect' || candidate.batch.acquisitionStatus !== 'ended' || candidate.batch.status !== 'draft' || ['collected', 'superseded'].includes(candidate.status) || candidate.wrongQuestionId || candidate.session) throw new ConflictException('题目已收录、学习或失效，请刷新核对')
      if (candidate.revision !== command.expectedRevision || candidate.batch.revision !== command.expectedBatchRevision) throw new ConflictException('内容已更新，请重新核对')
      const verification: QuestionVerification = { complete: true, structureConfirmed: true, missing: [], answerStatus: command.card.userAnswer.trim() ? 'readable' : 'blank', source: 'user' }
      if (command.decision !== 'excluded' && command.decision !== 'pending') {
        if (!['short_answer', 'fill_blank', 'single_choice', 'multiple_choice', 'true_false'].includes(command.card.type)) throw new BadRequestException('题型无效，请重新核对')
        this.requireVerified(command.card, verification)
        if (!validPhotoChoiceAnswer(command.card, command.assessment.correctAnswer)) throw new BadRequestException(PHOTO_CHOICE_ANSWER_ERROR)
      }
      const card = { ...(candidate.card as Record<string, unknown>), ...command.card, correctAnswer: command.assessment.correctAnswer, analysis: command.assessment.analysis, recognitionEvidence: command.decision === 'pending' ? null : verification }
      const review = { model: original.model, current: command.assessment, decision: command.decision }
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: command.expectedRevision, status: { notIn: ['collected', 'superseded'] }, wrongQuestionId: null, session: { is: null } }, data: {
        card: card as Prisma.InputJsonValue, review, selected: command.decision === 'pending' ? candidate.selected : command.decision === 'collect', verification: command.decision === 'pending' ? Prisma.DbNull : verification as unknown as Prisma.InputJsonValue,
        recognitionEvidence: command.decision === 'pending' ? Prisma.DbNull : verification as unknown as Prisma.InputJsonValue, status: command.decision === 'excluded' || command.decision === 'pending' ? 'needs_review' : 'ready', error: null, solution: Prisma.DbNull, revision: { increment: 1 },
      } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新核对')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: command.expectedBatchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新核对')
      return this.view(await this.owned(userId, candidate.batchId, tx))
    })
  }

  /** Records one recognized question without treating an unconfirmed verdict as an error occurrence. */
  async recordCandidate(userId: number, candidateId: string, expectedRevision: number, expectedBatchRevision: number, requestId: string, confirmCorrectedSource = false): Promise<PhotoSavedResult> {
    validId(candidateId); validRequestId(requestId)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || !Number.isSafeInteger(expectedBatchRevision) || expectedBatchRevision < 1) throw new BadRequestException('版本号无效')
    const fingerprint = digest({ candidateId, expectedRevision, expectedBatchRevision, ...(confirmCorrectedSource ? { confirmCorrectedSource } : {}) })
    return this.receipt(userId, `candidate:record:${candidateId}`, requestId, fingerprint, async tx => {
      const source = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, select: { batchId: true } })
      if (!source) throw new NotFoundException('题目不存在')
      // Page agents lock pages before the batch. Take the same locks in a stable order.
      await tx.$queryRaw`SELECT id FROM "photo_study_pages" WHERE batch_id = ${source.batchId}::uuid ORDER BY id FOR UPDATE`
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { batch: true, savedQuestion: true } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (candidate.status === 'superseded') throw new ConflictException('题目已有后继版本，请返回本次上传核对')
      if (candidate.savedQuestion) {
        if (candidate.savedQuestion.userId !== userId) throw new NotFoundException('题目不存在')
        return { candidateId, savedQuestionId: candidateId }
      }
      await tx.$queryRaw`SELECT id FROM "photo_study_batches" WHERE id = ${candidate.batchId}::uuid FOR UPDATE`
      const batch = await tx.photoStudyBatch.findFirst({ where: { id: candidate.batchId, userId } })
      const review = wholePageReview(candidate)
      if (!batch || batch.mode !== 'collect' || batch.status !== 'draft' || candidate.wrongQuestionId || !review) throw new ConflictException('题目状态已改变，请刷新')
      if (candidate.revision !== expectedRevision || batch.revision !== expectedBatchRevision) throw new ConflictException('内容已更新，请刷新')
      const confirmingCorrection = needsRecordedAnswerReview(candidate, batch)
      if (confirmingCorrection && confirmCorrectedSource !== true) throw new ConflictException(reviewCorrectedAnswer)
      const card = candidate.card as Record<string, unknown> | null
      if (!card || typeof card.title !== 'string' || !card.title.trim()) throw new ConflictException('尚未识别出题目')
      if (batch.targetNotebookId !== null && !await tx.studentWrongQuestionNotebook.findFirst({ where: { id: batch.targetNotebookId, userId }, select: { id: true } })) throw new NotFoundException('错题本不存在')
      const activePages = await tx.photoStudyPage.findMany({ where: { batchId: candidate.batchId }, select: { id: true, width: true, height: true, agentState: true } })
      const running = activePages.filter(page => confirmingCorrection
        ? photoPageAgentView(page.agentState)?.status === 'running'
        : (page.agentState as { status?: string } | null)?.status === 'running')
      if (confirmingCorrection && running.length) throw new ConflictException('请先结束识别再确认录入')
      if (running.some(page => (page.agentState as { batchRevision?: number }).batchRevision !== expectedBatchRevision)) throw new ConflictException('识别状态已改变，请刷新')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: batch.id, userId, revision: expectedBatchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请刷新')
      for (const page of running) await tx.photoStudyPage.update({ where: { id: page.id }, data: { agentState: { ...(page.agentState as Record<string, unknown>), batchRevision: expectedBatchRevision + 1 } as Prisma.InputJsonValue } })
      await tx.photoSavedQuestion.create({ data: { candidateId, userId, notebookId: batch.targetNotebookId } })
      const owner = wholePageSource(candidate)
      const frame = activePages.find(page => page.id === owner?.pageId)
      const frameRegions = photoPageAgentView(frame?.agentState)?.questionFrames?.find(item => item.candidateId === candidateId)?.regions
      let displayRegions: Region[] | undefined
      if (frameRegions?.length && frameRegions.every(region => region.pageId === owner?.pageId)) {
        try { displayRegions = validateRegions(frameRegions, activePages) } catch { /* Keep the original page when a provisional frame is invalid. */ }
      }
      const savedSource = displayRegions ? { ...(candidate.source as Record<string, unknown>), displayRegions } as Prisma.InputJsonValue : undefined
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: expectedRevision, wrongQuestionId: null }, data: {
        status: 'collected', revision: { increment: 1 }, ...(!confirmingCorrection && savedSource ? { source: savedSource } : {}),
        ...(confirmingCorrection ? { review: { ...review, decision: 'collect' }, selected: false } : {}),
      } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请刷新')
      return { candidateId, savedQuestionId: candidateId }
    })
  }

  async editRecordedAnswer(userId: number, candidateId: string, answer: string, expectedRevision: number, expectedBatchRevision: number, requestId: string, confirmProtectedRevision = false): Promise<BatchView> {
    validId(candidateId); validRequestId(requestId)
    if (typeof answer !== 'string' || answer.length > 8000 || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || !Number.isSafeInteger(expectedBatchRevision) || expectedBatchRevision < 1) throw new BadRequestException('作答或版本无效')
    const fingerprint = digest({ candidateId, answer, expectedRevision, expectedBatchRevision, ...(confirmProtectedRevision ? { confirmProtectedRevision } : {}) })
    return this.receipt(userId, `candidate:edit-answer:${candidateId}`, requestId, fingerprint, async tx => {
      const initial = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, select: { batchId: true } })
      if (!initial) throw new NotFoundException('题目不存在')
      await tx.$queryRaw`SELECT id FROM "photo_study_pages" WHERE batch_id = ${initial.batchId}::uuid ORDER BY id FOR UPDATE`
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      await tx.$queryRaw`SELECT id FROM "photo_study_batches" WHERE id = ${initial.batchId}::uuid FOR UPDATE`
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: recordedAnswerInclude })
      if (!candidate || (candidate.savedQuestion && candidate.savedQuestion.userId !== userId)
        || (candidate.session && candidate.session.userId !== userId)) throw new NotFoundException('题目不存在')
      if (candidate.batch.contractVersion !== 3 || candidate.batch.status !== 'draft' || candidate.wrongQuestionId || (candidate.session && !candidate.savedQuestion) || candidate.status === 'superseded') throw new ConflictException('题目已有学习记录或状态已改变，请返回错题本查看')
      if (candidate.revision !== expectedRevision || candidate.batch.revision !== expectedBatchRevision) throw new ConflictException('内容已更新，请刷新')
      const review = wholePageReview(candidate), card = candidate.card as Record<string, unknown> | null
      if (!review || !card || typeof card.type !== 'string' || !Array.isArray(card.options)) throw new ConflictException('题目内容不可用，请重新识别')

      const evidence = candidate.recognitionEvidence as Record<string, unknown> | null
      const answerEvidence = { ...(evidence || { complete: false, missing: ['题面完整性未确认'] }), answerStatus: answer.trim() ? 'readable' : 'blank', source: 'user' }
      if (candidate.savedQuestion) {
        if (candidate.status !== 'collected' || candidate.batch.mode !== 'collect') throw new ConflictException('题目状态已改变，请刷新')
        if (answer === card.userAnswer) return this.view(await this.owned(userId, candidate.batchId, tx))
        if (confirmProtectedRevision !== true) throw new ConflictException('请先确认纠正这道已录入题目')
        const currentReview = pendingModelChoiceReview(this.editableCard(candidate.card), review) ?? review
        return this.reviseRecordedAnswer(tx, userId, candidate, answer, card, answerEvidence, currentReview)
      }

      const correctionPending = needsRecordedAnswerReview(candidate, candidate.batch)
      const normalized = answer.normalize('NFKC').trim().toUpperCase()
      const reference = review.current.correctAnswer.normalize('NFKC').trim().toUpperCase()
      const choiceCard = { type: card.type, options: card.options as Array<{ label: string }> }
      let verdict: 'correct' | 'wrong' | 'pending' = 'pending'
      if (!correctionPending && evidence?.complete === true && validPhotoChoiceOptions(card.options) && ['single_choice', 'multiple_choice'].includes(card.type) && validPhotoChoiceAnswer(choiceCard, normalized) && validPhotoChoiceAnswer(choiceCard, reference)) {
        const optionLabels = choiceCard.options.map(option => option.label.trim().toUpperCase())
        const normalizeChoice = (value: string) => {
          if (card.type !== 'multiple_choice') return value
          const parts = value.split(/[,，、\s]+/).filter(Boolean).flatMap(part => optionLabels.every(label => /^[A-Z]$/.test(label)) && !optionLabels.includes(part) ? [...part] : [part])
          return parts.sort().join('\u0000')
        }
        verdict = normalizeChoice(normalized) === normalizeChoice(reference) ? 'correct' : 'wrong'
      }
      const updated = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: expectedBatchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (updated.count !== 1) throw new ConflictException('内容已更新，请刷新')
      for (const page of candidate.batch.pages) {
        const state = page.agentState as Record<string, unknown> | null
        if (state?.status === 'running') {
          if (state.batchRevision !== expectedBatchRevision) throw new ConflictException('识别状态已改变，请刷新')
          await tx.photoStudyPage.update({ where: { id: page.id }, data: { agentState: { ...state, batchRevision: expectedBatchRevision + 1 } as Prisma.InputJsonValue } })
        }
      }
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: expectedRevision, wrongQuestionId: null }, data: {
        card: { ...card, userAnswer: answer, ...(correctionPending ? { recognitionEvidence: answerEvidence } : {}) } as Prisma.InputJsonValue,
        review: { ...review, current: { ...review.current, verdict } } as Prisma.InputJsonValue,
        recognitionEvidence: answerEvidence as Prisma.InputJsonValue, revision: { increment: 1 },
      } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请刷新')
      return this.view(await this.owned(userId, candidate.batchId, tx))
    })
  }

  private async reviseRecordedAnswer(
    tx: Prisma.TransactionClient,
    userId: number,
    candidate: RecordedAnswer,
    answer: string,
    card: Record<string, unknown>,
    evidence: Record<string, unknown>,
    review: WholePageReview,
  ): Promise<BatchView> {
    const source = wholePageSource(candidate)
    if (!candidate.batch.pages.some(page => page.id === source?.pageId)) throw new ConflictException('原题来源无效，请返回本次上传核对')
    if (candidate.batch.pages.some(item => photoPageAgentView(item.agentState)?.status === 'running')) throw new ConflictException('请先结束识别再纠正题目')

    const lineage = candidate.lineage as Prisma.JsonObject | null
    const correctedCard = { ...card, userAnswer: answer, correctAnswer: review.current.correctAnswer, analysis: review.current.analysis, recognitionEvidence: evidence }
    delete (correctedCard as Record<string, unknown>).originalVerdict
    const successor = await tx.photoStudyCandidate.create({ data: {
      batchId: candidate.batchId,
      regions: candidate.regions as Prisma.InputJsonValue,
      source: candidate.source as Prisma.InputJsonValue,
      displayOrder: candidate.displayOrder,
      lineage: { predecessorIds: [candidate.id] },
      status: 'needs_review',
      selected: false,
      card: correctedCard as Prisma.InputJsonValue,
      rawCard: candidate.rawCard === null ? Prisma.DbNull : candidate.rawCard as Prisma.InputJsonValue,
      recognitionEvidence: evidence as Prisma.InputJsonValue,
      review: { model: review.model, current: { ...review.current, verdict: 'pending' }, decision: 'pending' },
      error: candidate.error,
    } })
    const superseded = await tx.photoStudyCandidate.updateMany({
      where: { id: candidate.id, revision: candidate.revision, status: 'collected', wrongQuestionId: null },
      data: { status: 'superseded', selected: false, lineage: { ...lineage, successorIds: [successor.id] }, revision: { increment: 1 } },
    })
    if (superseded.count !== 1) throw new ConflictException('内容已更新，请刷新')
    // Invalidate in-flight coaching writes without copying or changing the old conversation.
    if (candidate.session) {
      const retired = await tx.photoStudySession.updateMany({
        where: { id: candidate.session.id, userId, candidateId: candidate.id }, data: { revision: { increment: 1 } },
      })
      if (retired.count !== 1) throw new ConflictException('学习记录已更新，请刷新')
    }

    const viewState = candidate.batch.viewState as BatchViewState | null
    const updated = await tx.photoStudyBatch.updateMany({
      where: { id: candidate.batchId, userId, revision: candidate.batch.revision, status: 'draft' },
      data: {
        revision: { increment: 1 },
        ...(viewState?.selectedCandidateId === candidate.id ? { viewState: { ...viewState, selectedCandidateId: successor.id } } : {}),
      },
    })
    if (updated.count !== 1) throw new ConflictException('内容已更新，请刷新')

    const replaceId = (id: string) => id === candidate.id ? successor.id : id
    for (const page of candidate.batch.pages) {
      const pageView = photoPageAgentView(page.agentState)
      const pageState = page.agentState as Prisma.JsonObject | null
      const candidateKeys = pageState?.candidateKeys as Prisma.JsonObject | undefined
      if (!pageView || !pageState || !(pageView.visibleCandidateIds?.includes(candidate.id)
        || Object.values(candidateKeys ?? {}).includes(candidate.id)
        || pageView.questionFrames?.some(frame => frame.candidateId === candidate.id))) continue
      await tx.photoStudyPage.update({ where: { id: page.id }, data: {
        agentState: {
          ...pageState,
          batchRevision: candidate.batch.revision + 1,
          ...(pageView.visibleCandidateIds ? { visibleCandidateIds: pageView.visibleCandidateIds.map(replaceId) } : {}),
          ...(candidateKeys ? { candidateKeys: Object.fromEntries(Object.entries(candidateKeys).map(([key, id]) => [key, id === candidate.id ? successor.id : id])) } : {}),
          ...(pageView.questionFrames ? { questionFrames: pageView.questionFrames.map(frame => ({ ...frame, candidateId: replaceId(frame.candidateId) })) } : {}),
        },
      } })
    }
    await this.references?.cancel(tx, [candidate.id])
    return this.view(await this.owned(userId, candidate.batchId, tx))
  }

  async reselectPage(userId: number, pageId: string, expectedRevision: number, requestId: string): Promise<BatchView> {
    validId(pageId); validRequestId(requestId)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `page:reselect:${pageId}`, requestId, digest({ pageId, expectedRevision }), async tx => {
      const initial = await tx.photoStudyPage.findFirst({ where: { id: pageId, batch: { userId } }, select: { batchId: true } })
      if (!initial) throw new NotFoundException('图片不存在')
      await tx.$queryRaw`SELECT id FROM "photo_study_pages" WHERE batch_id = ${initial.batchId}::uuid ORDER BY id FOR UPDATE`
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE batch_id = ${initial.batchId}::uuid ORDER BY id FOR UPDATE`
      await tx.$queryRaw`SELECT id FROM "photo_study_batches" WHERE id = ${initial.batchId}::uuid FOR UPDATE`
      const batch = await tx.photoStudyBatch.findFirst({ where: { id: initial.batchId, userId }, include: { pages: true, candidates: { include: { savedQuestion: true, session: true } } } })
      if (!batch || batch.contractVersion !== 3 || (batch.mode !== 'collect' && !wholePageTeachingBatch(batch)) || batch.status !== 'draft') throw new ConflictException('本批次不能调整识别范围')
      if (batch.revision !== expectedRevision) throw new ConflictException('内容已更新，请刷新')
      const page = batch.pages.find(item => item.id === pageId)
      if (!page) throw new NotFoundException('图片不存在')
      if ((page.agentState as { status?: string } | null)?.status === 'running') throw new ConflictException('请先停止当前识别')
      const retained = batch.candidates.filter(candidate => candidatePageIds(candidate).includes(pageId) && !candidate.savedQuestion && !candidate.wrongQuestionId && !candidate.session && !photoUserEdited(candidate) && candidate.status !== 'superseded')
      if (retained.length) await tx.photoStudyCandidate.updateMany({ where: { id: { in: retained.map(item => item.id) } }, data: { status: 'superseded', revision: { increment: 1 } } })
      const changed = await tx.photoStudyBatch.updateMany({ where: { id: batch.id, userId, revision: expectedRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请刷新')
      for (const other of batch.pages) {
        const state = other.agentState as Record<string, unknown> | null
        if (other.id === pageId) await tx.photoStudyPage.update({ where: { id: other.id }, data: { agentState: Prisma.DbNull } })
        else if (state?.status === 'running' && state.batchRevision === expectedRevision) await tx.photoStudyPage.update({ where: { id: other.id }, data: { agentState: { ...state, batchRevision: expectedRevision + 1 } as Prisma.InputJsonValue } })
      }
      return this.view(await this.owned(userId, batch.id, tx))
    })
  }

  /** Saves an explicitly selected non-wrong question without creating an error occurrence. */
  async saveFavorite(userId: number, candidateId: string, expectedRevision: number, expectedBatchRevision: number, requestId: string): Promise<PhotoSavedResult> {
    validId(candidateId); validRequestId(requestId)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 || !Number.isSafeInteger(expectedBatchRevision) || expectedBatchRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `candidate:favorite:${candidateId}`, requestId, digest({ candidateId, expectedRevision, expectedBatchRevision }), async tx => {
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await tx.photoStudyCandidate.findFirst({ where: { id: candidateId, batch: { userId } }, include: { batch: true, session: true, savedQuestion: true } })
      if (!candidate) throw new NotFoundException('题目不存在')
      if (candidate.status === 'superseded') throw new ConflictException('题目已有后继版本，请返回本次上传核对')
      if (needsRecordedAnswerReview(candidate, candidate.batch)) throw new ConflictException(reviewCorrectedAnswer)
      if (candidate.savedQuestion) { if (candidate.savedQuestion.userId !== userId) throw new NotFoundException('题目不存在'); return { candidateId, savedQuestionId: candidateId } }
      const review = wholePageReview(candidate)
      if (!review || review.current.verdict === 'wrong' || candidate.batch.mode !== 'collect' || candidate.batch.status !== 'draft' || candidate.batch.acquisitionStatus !== 'ended' || !candidate.selected || candidate.wrongQuestionId || candidate.session) throw new ConflictException('请重新核对待收藏题目')
      if (candidate.revision !== expectedRevision || candidate.batch.revision !== expectedBatchRevision) throw new ConflictException('内容已更新，请重新核对')
      const card = candidate.card as unknown as EditableCard
      const verification: QuestionVerification = { complete: true, structureConfirmed: true, missing: [], answerStatus: card?.userAnswer?.trim() ? 'readable' : 'blank', source: 'user' }
      this.requireVerified(card, verification)
      if (!card.userAnswer.trim() || !review.current.correctAnswer.trim() || !review.current.analysis.trim()) throw new ConflictException('请补充原作答、参考答案和解题说明')
      if (!validPhotoChoiceAnswer(card, review.current.correctAnswer)) throw new ConflictException(PHOTO_CHOICE_ANSWER_ERROR)
      if (candidate.batch.targetNotebookId !== null && !await tx.studentWrongQuestionNotebook.findFirst({ where: { id: candidate.batch.targetNotebookId, userId }, select: { id: true } })) throw new NotFoundException('错题本不存在')
      // Match wrong-question collection: candidate, batch, then the shared identity lock.
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: expectedBatchRevision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新核对')
      if (await this.collectionOwner.findDuplicate({ userId, card: candidate.card }, tx)) throw new ConflictException('已有相同题目，请保留原记录并排除此候选')
      await tx.photoSavedQuestion.create({ data: { candidateId, userId, notebookId: candidate.batch.targetNotebookId } })
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: expectedRevision, wrongQuestionId: null }, data: { status: 'collected', card: { ...(candidate.card as Record<string, unknown>), originalVerdict: review.current.verdict } as Prisma.InputJsonValue, review: { ...review, decision: 'collect' }, verification: verification as unknown as Prisma.InputJsonValue, recognitionEvidence: verification as unknown as Prisma.InputJsonValue, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新核对')
      return { candidateId, savedQuestionId: candidateId }
    })
  }

  async listFavorites(userId: number): Promise<PhotoSavedQuestion[]> {
    const rows = await this.prisma.photoSavedQuestion.findMany({ where: { userId, candidate: { batch: { userId }, status: 'collected' } }, include: { candidate: { include: { batch: { select: { id: true, revision: true, mode: true } }, session: { select: { id: true } } } } }, orderBy: { createdAt: 'desc' } })
    return rows.map(row => {
      const candidate = row.candidate
      const card = this.editableCard(candidate.card)!
      const review = wholePageReview(candidate)!
      const safeReview = candidate.batch.mode === 'collect' && candidate.wrongQuestionId == null ? pendingModelChoiceReview(card, review) : null
      return { id: row.candidateId, notebookId: row.notebookId, createdAt: row.createdAt.toISOString(), batchId: candidate.batchId, batchRevision: candidate.batch.revision, revision: candidate.revision, sessionId: candidate.session?.id ?? null, card, assessment: (safeReview || review).current }
    })
  }

  private view(row: any): BatchView {
    return photoChoiceReferenceView<BatchView>({
      viewState: row.viewState as BatchViewState | null ?? null, modelBudget: { startedAt: row.modelBudget?.startedAt ? new Date(row.modelBudget.startedAt).toISOString() : null, deadlineAt: row.modelBudget?.startedAt ? new Date(row.modelBudget.startedAt + 600_000).toISOString() : null, paused: !!row.modelBudget?.startedAt && Date.now() - row.modelBudget.startedAt >= 600_000, busy: (row.modelBudget?.busyUntil ?? 0) > Date.now() }, name: row.displayName || `本次上传 ${new Date(row.createdAt ?? Date.now()).toISOString().slice(0, 10)}`, contractVersion: row.contractVersion ?? 1, acquisitionStatus: row.acquisitionStatus ?? 'ended', decisionRevision: row.decisionRevision ?? 1, id: row.id, revision: row.revision, mode: row.mode, collectionStyle: row.collectionStyle, targetNotebookId: row.targetNotebookId, status: row.status,
      pages: row.pages.map((page: any) => ({ id: page.id, order: page.order, width: page.width, height: page.height, agent: photoPageAgentView(page.agentState) })),
      candidates: [...row.candidates].sort((left: any, right: any) => {
        if (left.displayOrder != null || right.displayOrder != null) return (left.displayOrder ?? 999) - (right.displayOrder ?? 999)
        const position = (candidate: any) => {
          const source = wholePageSource(candidate)
          if (source) return [row.pages.find((page: any) => page.id === source.pageId)?.order ?? 999, 0, 0]
          const regions = candidate.regions as Region[]
          return regions.map(region => [row.pages.find((page: any) => page.id === region.pageId)?.order ?? 999, region.rect.y, region.rect.x]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])[0] ?? [999, 0, 0]
        }
        const a = position(left), b = position(right)
        return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
      }).map((candidate: any) => {
        const reference = row.references?.get(candidate.id)
        const answer = reference?.status === 'ready' ? reference.reference?.correctAnswer : (candidate.card as any)?.correctAnswer
        const source = wholePageSource(candidate)
        const questionNumber = (value: string) => value.normalize('NFKC').replace(/\s+/g, '').toUpperCase()
        const possibleDuplicate = row.contractVersion >= 3 && !candidate.savedQuestion && !!source && row.candidates.some((other: any) => {
          if (other.id === candidate.id || !other.savedQuestion) return false
          const prior = wholePageSource(other)
          return !!prior && prior.pageId === source.pageId && questionNumber(prior.questionNo) === questionNumber(source.questionNo)
        })
        const revisionNeedsReview = needsRecordedAnswerReview(candidate, row)
        let displayRegions: Region[] | undefined
        const storedRegions = (candidate.source as { displayRegions?: Region[] } | null)?.displayRegions
        if ((candidate.savedQuestion || revisionNeedsReview) && source && Array.isArray(storedRegions) && storedRegions.every(region => region?.pageId === source.pageId)) {
          try { displayRegions = validateRegions(storedRegions, row.pages) } catch { /* Original page remains available. */ }
        }
        return {
          ...(displayRegions ? { displayRegions } : {}),
          ...(candidate.session && row.completedSessions?.has(candidate.session.id) ? { coachingCompleted: true } : {}),
          ...(revisionNeedsReview ? { revisionNeedsReview: true as const } : {}),
          source, ...(possibleDuplicate ? { possibleDuplicate: true } : {}), review: wholePageReview(candidate), sessionId: candidate.session?.id ?? null, savedQuestionId: candidate.savedQuestion?.candidateId ?? null, lineage: candidate.lineage as any ?? null, verification: candidate.verification as QuestionVerification | null ?? null, rawCard: this.editableCard(candidate.rawCard), ...(row.contractVersion >= 2 && answer ? { referenceAnswer: { value: answer, source: 'model_reference' as const } } : {}), ...(reference ? { referenceStatus: reference.status } : {}), recognitionEvidence: candidate.recognitionEvidence as any ?? null, id: candidate.id, revision: candidate.revision, regions: candidate.regions as Region[], selected: candidate.selected,
          status: candidate.status, card: this.editableCard(candidate.card), wrongQuestionId: candidate.wrongQuestionId, error: candidate.error || reference?.error || null,
        }
      }),
    })
  }

  private editableCard(value: unknown): EditableCard | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const card = value as Record<string, any>
    return { title: card.title, type: card.type, subject: card.subject ?? null, options: card.options ?? [], userAnswer: card.userAnswer ?? '' }
  }

  private async owned(userId: number, id: string, tx: Prisma.TransactionClient | PrismaClient = this.prisma) {
    const row = await tx.photoStudyBatch.findFirst({ where: { id: validId(id), userId }, include: batchInclude })
    if (!row) throw new NotFoundException('拍题批次不存在')
    const showRecordedCompletion = row.mode === 'collect' && row.contractVersion === 3
    const sessionIds = row.candidates.flatMap(candidate => {
      const recorded = candidate.savedQuestion || candidate.wrongQuestionId
      return candidate.session && (row.mode === 'teacher' || (showRecordedCompletion && recorded)) ? [candidate.session.id] : []
    })
    const [budget, references, completed] = await Promise.all([
      tx.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation: `batch:model:${id}`, requestId: 'budget' } } }),
      this.references?.readMany(userId, row.candidates.map(candidate => candidate.id), tx),
      sessionIds.length ? tx.photoStudySession.findMany({
        where: { userId, id: { in: sessionIds }, coachingState: { path: ['completion', 'completedAt'], not: Prisma.AnyNull } },
        select: { id: true },
      }) : [],
    ])
    const completedSessions = new Set(completed.map(session => session.id))
    return { ...row, modelBudget: budget?.result, references, completedSessions }
  }

  private async receipt<T>(userId: number, operation: string, requestId: string, fingerprint: string, action: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    validRequestId(requestId)
    try {
      return await this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`${userId}:${operation}:${requestId}`}, 0))`
        const existing = await tx.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation, requestId } } })
        if (existing) {
          if (existing.fingerprint !== fingerprint) throw new ConflictException('请求编号已用于其他内容')
          if (operation === 'teacher:start') {
            const sessionId = (existing.result as any)?.sessionId
            const active = await tx.photoStudySession.findFirst({ where: { id: sessionId, userId, candidate: { batch: { userId } } }, include: { candidate: { select: { batchId: true, status: true } } } })
            if (!active || active.candidate.status === 'superseded') throw new ConflictException({ message: '题目已有后继版本，请返回本次上传核对', ...(active ? { recovery: { batchId: active.candidate.batchId } } : {}) })
          }
          return photoChoiceReferenceView(existing.result as T)
        }
        const result = await action(tx)
        await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint, result: result as Prisma.InputJsonValue } })
        return result
      })
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error
      const raced = await this.prisma.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation, requestId } } })
      if (raced && raced.fingerprint === fingerprint) return photoChoiceReferenceView(raced.result as T)
      throw new ConflictException('请求编号已用于其他内容')
    }
  }

  async createBatch(userId: number, mode: PhotoMode | undefined, requestId: string, targetNotebookId: number | null = null, collectionStyle: CollectionStyle = 'batch', incremental = false): Promise<BatchView> {
    mode = mode ?? (targetNotebookId === null ? 'teacher' : 'collect')
    if (!modes.has(mode)) throw new BadRequestException('拍题模式无效')
    if (typeof incremental !== 'boolean' || (incremental && (mode === 'solve' || collectionStyle !== 'batch')) || !['batch', 'manual_single'].includes(collectionStyle) || (collectionStyle === 'manual_single' && mode !== 'collect')) throw new BadRequestException('收录方式无效')
    if (targetNotebookId !== null) {
      if (!Number.isSafeInteger(targetNotebookId) || targetNotebookId < 1) throw new BadRequestException('错题本编号无效')
      await this.notebooks.requireOwned(userId, targetNotebookId)
    }
    return this.receipt(userId, 'batch:create', requestId, digest({ mode, targetNotebookId, ...(collectionStyle === 'manual_single' ? { collectionStyle } : {}), ...(incremental ? { incremental } : {}) }), async tx => {
      const row = await tx.photoStudyBatch.create({ data: { userId, mode, targetNotebookId, collectionStyle, contractVersion: collectionStyle === 'manual_single' ? 1 : incremental ? 3 : 2, acquisitionStatus: collectionStyle === 'manual_single' ? 'ended' : 'collecting' }, include: batchInclude })
      return this.view(row)
    })
  }

  async changeIntention(userId: number, id: string, mode: PhotoMode, expectedRevision: number, requestId: string): Promise<BatchView> {
    if (!modes.has(mode)) throw new BadRequestException('拍题模式无效')
    return this.changeDecision(userId, id, expectedRevision, requestId, 'intention', { mode })
  }

  async acquisition(userId: number, id: string, action: 'end' | 'resume', expectedRevision: number, requestId: string): Promise<BatchView> {
    if (!['end', 'resume'].includes(action)) throw new BadRequestException('采集操作无效')
    return this.changeDecision(userId, id, expectedRevision, requestId, 'acquisition', { acquisitionStatus: action === 'end' ? 'ended' : 'collecting' })
  }

  private async changeDecision(userId: number, id: string, expectedRevision: number, requestId: string, operation: string, data: { mode?: PhotoMode; acquisitionStatus?: string }): Promise<BatchView> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `batch:${operation}:${validId(id)}`, requestId, digest({ expectedRevision, data }), async tx => {
      const batch = await this.owned(userId, id, tx)
      if (data.acquisitionStatus === 'ended') {
        const operation = `batch:model:${id}`
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`${userId}:${operation}`}, 0))`
        const budget = await tx.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation, requestId: 'budget' } } })
        if (budget && !((budget.result as any)?.busyUntil > Date.now())) await tx.photoStudyReceipt.update({ where: { userId_operation_requestId: { userId, operation, requestId: 'budget' } }, data: { result: { startedAt: Date.now() } } })
      }
      if (data.acquisitionStatus === 'ended' && !batch.pages.length) throw new BadRequestException('请先上传题图')
      if (data.mode && batch.collectionStyle === 'manual_single') throw new ConflictException('历史单题任务保留原模式')
      if (data.mode && wholePageTeachingBatch(batch) && (batch.pages.some(page => page.agentState) || batch.candidates.some(candidate => wholePageSource(candidate)))) throw new ConflictException('请另开一批识别题目')
      if (data.mode && data.mode !== 'collect' && batch.candidates.some(candidate => wholePageSource(candidate))) throw new ConflictException('整页题目请在核对收录后从错题本继续学习')
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, status: 'draft', revision: expectedRevision }, data: { ...data, decisionRevision: { increment: 1 }, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      return this.view(await this.owned(userId, id, tx))
    })
  }

  async reorderPages(userId: number, id: string, pageIds: string[], expectedRevision: number, requestId: string): Promise<BatchView> {
    if (!Array.isArray(pageIds) || pageIds.length > 3 || new Set(pageIds).size !== pageIds.length) throw new BadRequestException('页序无效')
    pageIds.forEach(validId)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `batch:pages:${validId(id)}`, requestId, digest({ pageIds, expectedRevision }), async tx => {
      const batch = await this.owned(userId, id, tx)
      if (batch.acquisitionStatus !== 'collecting' || batch.candidates.length) throw new ConflictException('请在识别前调整图片')
      if (pageIds.some(pageId => !batch.pages.some(page => page.id === pageId))) throw new BadRequestException('图片不属于本次上传')
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, status: 'draft', revision: expectedRevision }, data: { decisionRevision: { increment: 1 }, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      await tx.photoStudyPage.deleteMany({ where: { batchId: id, id: { notIn: pageIds } } })
      for (const [order, pageId] of pageIds.entries()) await tx.photoStudyPage.update({ where: { id: pageId }, data: { order } })
      return this.view(await this.owned(userId, id, tx))
    })
  }

  async changeStructure(userId: number, id: string, command: StructureCommand, requestId: string): Promise<BatchView> {
    if (!command || !Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 1 || !Array.isArray(command.candidates) || !command.candidates.length || command.candidates.length > 20 || !Array.isArray(command.groups) || !command.groups.length || command.groups.length > 20) throw new BadRequestException('结构调整内容无效')
    const ids = command.candidates.map(candidate => { validId(candidate.id); if (!Number.isSafeInteger(candidate.expectedRevision) || candidate.expectedRevision < 1) throw new BadRequestException('题目版本无效'); return candidate.id })
    if (new Set(ids).size !== ids.length) throw new BadRequestException('题目重复')
    return this.receipt(userId, `batch:structure:${validId(id)}`, requestId, digest(command), async tx => {
      await tx.$queryRaw`SELECT id FROM photo_study_candidates WHERE batch_id = ${id}::uuid ORDER BY id FOR UPDATE`
      const batch = await this.owned(userId, id, tx)
      const originals = await tx.photoStudyCandidate.findMany({ where: { id: { in: ids }, batchId: id, status: { not: 'superseded' } }, include: { session: true } })
      if (originals.length !== ids.length) throw new NotFoundException('题目不存在')
      if (originals.some(candidate => wholePageSource(candidate))) throw new ConflictException('整页题卡不支持调整题框，请核对题面或另行人工框选')
      if (command.allowProtectedRevision !== undefined && typeof command.allowProtectedRevision !== 'boolean') throw new BadRequestException('纠正确认无效')
      if (!command.allowProtectedRevision && originals.some(candidate => candidate.session || candidate.wrongQuestionId || candidate.status === 'collected')) throw new ConflictException('已学或已收录题目请使用纠正识别')
      if (originals.some(candidate => command.candidates.find(expected => expected.id === candidate.id)?.expectedRevision !== candidate.revision)) throw new ConflictException('题目已更新，请重新核对')
      if (batch.candidates.length - originals.length + command.groups.length > 20) throw new BadRequestException('每批最多20道独立题')
      const groups = command.groups.map(group => validateRegions(group.regions, batch.pages))
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, status: { in: ['draft', 'completed'] }, revision: command.expectedRevision }, data: { status: 'draft', revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新核对')
      const successorIds: string[] = []
      for (const regions of groups) {
        const created = await tx.photoStudyCandidate.create({ data: { batchId: id, regions: regions as unknown as Prisma.InputJsonValue, lineage: { predecessorIds: ids } } })
        successorIds.push(created.id)
      }
      const supersededAt = new Date()
      const wrongIds = originals.flatMap(candidate => candidate.wrongQuestionId ? [candidate.wrongQuestionId] : [])
      if (wrongIds.length) await this.collectionOwner.supersede({ userId, wrongQuestionIds: wrongIds, supersededAt }, tx)
      await tx.photoStudySession.updateMany({ where: { candidateId: { in: ids }, userId }, data: { revision: { increment: 1 } } })
      // Retain original recognition, edits and verification as historical evidence.
      await this.references?.cancel(tx, ids)
      await tx.photoStudyCandidate.updateMany({ where: { id: { in: ids }, batchId: id }, data: { status: 'superseded', selected: false, lineage: { successorIds }, revision: { increment: 1 } } })
      return this.view(await this.owned(userId, id, tx))
    })
  }

  async readBatch(userId: number, id: string): Promise<BatchView> {
    let row = await this.owned(userId, id)
    // Repair only the earlier v2 partial-enrollment completion; keep all question and learning history.
    if (row.contractVersion >= 2 && row.collectionStyle === 'batch' && row.status === 'completed' && row.candidates.some(candidate => !wholePageResolved(candidate))) {
      await this.prisma.photoStudyBatch.updateMany({ where: { id, userId, contractVersion: { gte: 2 }, collectionStyle: 'batch', status: 'completed', revision: row.revision,
        candidates: { some: { status: { notIn: ['collected', 'superseded'] } } } }, data: { status: 'draft', revision: { increment: 1 } } })
      // A competing repair or edit owns the latest revision; never replace it with the old snapshot.
      row = await this.owned(userId, id)
    }
    return this.view(row)
  }

  async latestDraft(userId: number): Promise<BatchView | null> {
    const row = await this.prisma.photoStudyBatch.findFirst({ where: { userId, status: 'draft' }, orderBy: { updatedAt: 'desc' }, include: batchInclude })
    return row ? this.view(await this.owned(userId, row.id)) : null
  }

  async listDrafts(userId: number, offset: number): Promise<{ items: BatchView[]; nextOffset: number | null }> {
    const rows = await this.prisma.photoStudyBatch.findMany({
      where: { userId, status: 'draft' },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: offset, take: 21, include: batchInclude,
    })
    return { items: await Promise.all(rows.slice(0, 20).map(async row => this.view(await this.owned(userId, row.id)))), nextOffset: rows.length > 20 ? offset + 20 : null }
  }

  async listBatches(userId: number, offset: number): Promise<{ items: BatchView[]; nextOffset: number | null }> {
    const rows = await this.prisma.photoStudyBatch.findMany({ where: { userId }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], skip: offset, take: 21, include: batchInclude })
    return { items: await Promise.all(rows.slice(0, 20).map(async row => this.view(await this.owned(userId, row.id)))), nextOffset: rows.length > 20 ? offset + 20 : null }
  }

  async presentation(userId: number, id: string, input: { name?: string; candidateIds?: string[]; viewState?: BatchViewState; expectedRevision: number }, requestId: string): Promise<BatchView> {
    if (!input || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 1 || (input.name === undefined && input.candidateIds === undefined && input.viewState === undefined) || (input.name !== undefined && (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 120)) || (input.candidateIds !== undefined && (!Array.isArray(input.candidateIds) || input.candidateIds.length > 20 || new Set(input.candidateIds).size !== input.candidateIds.length))) throw new BadRequestException('名称或题序无效')
    return this.receipt(userId, `batch:presentation:${validId(id)}`, requestId, digest(input), async tx => {
      const batch = await this.owned(userId, id, tx)
      if (input.viewState !== undefined) {
        const state = input.viewState
        if (!state || typeof state !== 'object' || Array.isArray(state) || Object.keys(state).some(key => !['selectedCandidateId', 'pageId', 'filter', 'scrollTop'].includes(key)) || (state.selectedCandidateId != null && !batch.candidates.some(candidate => candidate.id === state.selectedCandidateId)) || (state.pageId != null && !batch.pages.some(page => page.id === state.pageId)) || (state.filter !== undefined && !['all', 'needs_review', 'learned', 'collected'].includes(state.filter)) || (state.scrollTop !== undefined && (!Number.isFinite(state.scrollTop) || state.scrollTop < 0 || state.scrollTop > 1_000_000))) throw new BadRequestException('来源组显示状态无效')
      }
      if (input.candidateIds && (input.candidateIds.length !== batch.candidates.length || input.candidateIds.some(candidateId => !batch.candidates.some(candidate => candidate.id === candidateId)))) throw new BadRequestException('题序必须包含本批次全部有效题目')
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, revision: input.expectedRevision }, data: { ...(input.name ? { displayName: input.name.trim() } : {}), ...(input.viewState !== undefined ? { viewState: input.viewState as Prisma.InputJsonValue } : {}), revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      for (const [displayOrder, candidateId] of (input.candidateIds ?? []).entries()) await tx.photoStudyCandidate.update({ where: { id: candidateId }, data: { displayOrder } })
      return this.view(await this.owned(userId, id, tx))
    })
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
    if (file.buffer.length > MAX_SOURCE_IMAGE_BYTES) throw new BadRequestException('每页图片不能超过10MiB')
    const source = sourceImageData(file.mimetype, file.buffer)
    let normalized: Buffer, width: number, height: number
    try {
      const image = sharp(source.data, { limitInputPixels: MAX_SOURCE_IMAGE_PIXELS, failOn: 'warning' }).rotate()
      const metadata = await image.metadata()
      if (!metadata.width || !metadata.height || metadata.width < 1 || metadata.height < 1 || metadata.width > 20000 || metadata.height > 20000 || (metadata.pages || 1) !== 1) throw new Error('invalid dimensions')
      normalized = await timePhotoPhase('image_normalize', () => image.toBuffer())
      const dimensions = await sharp(normalized).metadata()
      width = dimensions.width!; height = dimensions.height!
    } catch { throw new BadRequestException('图片无法解码或尺寸无效') }
    const sha256 = createHash('sha256').update(normalized).digest('hex')
    return timePhotoPhase('upload_database', () => this.receipt(userId, `page:save:${validId(batchId)}`, requestId, digest({ batchId, sha256 }), async tx => {
      // Match learning/edit/structure order before clearing existing verifications.
      await tx.$queryRaw`SELECT id FROM photo_study_candidates WHERE batch_id = ${batchId}::uuid ORDER BY id FOR UPDATE`
      const batch = await this.owned(userId, batchId, tx)
      if (batch.status !== 'draft') throw new ConflictException('批次已结束')
      const duplicate = await tx.photoStudyPage.findFirst({ where: { batchId, sha256 }, select: { id: true } })
      if (duplicate) return { ...await this.view(await this.owned(userId, batchId, tx)), uploadedPageId: duplicate.id }
      if (batch.pages.length >= 3) throw new BadRequestException('每批最多3张图片')
      const total = await tx.$queryRaw<Array<{ bytes: bigint }>>`SELECT COALESCE(SUM(octet_length(data)), 0)::bigint AS bytes FROM photo_study_pages WHERE batch_id = ${batchId}::uuid`
      if (Number(total[0].bytes) + normalized.length > 30 * 1024 * 1024) throw new BadRequestException('整批图片不能超过30MiB')
      const changed = await tx.photoStudyBatch.updateMany({ where: { id: batchId, userId, revision: batch.revision, status: 'draft' }, data: { acquisitionStatus: batch.contractVersion >= 2 ? 'collecting' : 'ended', decisionRevision: { increment: 1 }, revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      if (batch.contractVersion >= 2) await tx.photoStudyCandidate.updateMany({ where: { batchId, session: { is: null }, wrongQuestionId: null }, data: { verification: Prisma.DbNull } })
      const page = await tx.photoStudyPage.create({ select: { id: true }, data: { batchId, uploadKey: requestId, sha256, mimeType: source.mimeType, data: normalized, width, height, order: batch.pages.length } })
      return { ...await this.view(await this.owned(userId, batchId, tx)), uploadedPageId: page.id }
    }))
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
      if (batch.candidates.length >= 20) throw new BadRequestException('每批最多20道独立题，请保留本次草稿并分批处理')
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
      if (needsRecordedAnswerReview(candidate, batch)) throw new ConflictException(reviewCorrectedAnswer)
      if (candidate.status === 'collected' || candidate.wrongQuestionId !== null || (candidate.session && (batch.contractVersion < 2 || patch.regions !== undefined || patch.card !== undefined))) throw new ConflictException('题目已有学习记录，请新建题目')
      const pageReview = wholePageReview(candidate)
      if (pageReview && patch.regions !== undefined) throw new ConflictException('整页题卡不支持修改题框，请另行人工框选')
      const checkedRegions = patch.regions === undefined ? undefined : validateRegions(patch.regions, batch.pages)
      const reference = await this.references?.readCurrent(userId, candidateId, tx)
      const previousCard = candidate.card as Record<string, unknown> | null
      const solverChanged = patch.card !== undefined && (patch.card === null || !previousCard || JSON.stringify(solverFields(previousCard)) !== JSON.stringify(solverFields(patch.card)))
      const invalidateReference = patch.regions !== undefined || solverChanged
      const editedCard = patch.card && (batch.contractVersion < 2 || reference ? { ...previousCard, ...patch.card, ...(reference && solverChanged ? { correctAnswer: '', analysis: '', stepHints: [] } : {}) } : patch.card)
      const contentChanged = patch.regions !== undefined || patch.card !== undefined
      const changed = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, batchId, revision: expectedRevision, status: { notIn: ['collected', 'superseded'] }, wrongQuestionId: null, ...(contentChanged || batch.contractVersion < 2 ? { session: { is: null } } : {}) }, data: {
        ...(patch.selected !== undefined ? { selected: patch.selected } : {}),
        ...(patch.selected === false && candidate.status === 'recognizing' ? { status: 'located', error: null } : {}),
        ...(checkedRegions !== undefined ? { regions: checkedRegions as unknown as Prisma.InputJsonValue } : {}),
        ...(patch.card !== undefined ? { card: patch.card === null ? Prisma.DbNull : editedCard as Prisma.InputJsonValue } : patch.regions !== undefined ? { card: Prisma.DbNull } : {}),
        ...(contentChanged ? { verification: Prisma.DbNull, solution: Prisma.DbNull } : {}),
        ...((batch.contractVersion >= 2 ? reference ? invalidateReference : contentChanged : patch.regions !== undefined) ? { status: 'located', error: null } : {}),
        ...(pageReview && contentChanged ? { review: { ...pageReview, current: { verdict: 'pending', correctAnswer: '', analysis: '' }, decision: 'pending' }, selected: false, status: 'needs_review', error: '题目已修改，请重新核对参考答案和判定。' } : {}),
        revision: { increment: 1 },
      } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      const batchChanged = await tx.photoStudyBatch.updateMany({ where: { id: batchId, userId, revision: batch.revision, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (batchChanged.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      if (invalidateReference) await this.references?.cancel(tx, [candidateId])
      return this.view(await this.owned(userId, batchId, tx))
    })
  }

  async abandon(userId: number, id: string, expectedRevision: number, requestId: string): Promise<BatchView> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    return this.receipt(userId, `batch:abandon:${validId(id)}`, requestId, digest({ expectedRevision }), async tx => {
      const batch = await this.owned(userId, id, tx)
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, status: 'draft', revision: expectedRevision }, data: { status: 'abandoned', revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      await this.references?.cancel(tx, batch.candidates.map(candidate => candidate.id))
      return this.view(await this.owned(userId, id, tx))
    })
  }

  async complete(userId: number, id: string, expectedRevision: number, requestId: string, finishUnselected = false, discardRemaining = false): Promise<BatchView> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new BadRequestException('版本号无效')
    if (typeof discardRemaining !== 'boolean') throw new BadRequestException('结束方式无效')
    return this.receipt(userId, `batch:complete:${validId(id)}`, requestId, digest({ expectedRevision, ...(finishUnselected ? { finishUnselected } : {}), ...(discardRemaining ? { discardRemaining } : {}) }), async tx => {
      await this.owned(userId, id, tx)
      // Collection takes candidate locks before updating the batch; keep the same order.
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE batch_id = ${id}::uuid ORDER BY id FOR UPDATE`
      const batch = await this.owned(userId, id, tx)
      if (discardRemaining && (!finishUnselected || batch.collectionStyle !== 'batch')) throw new ConflictException('此批次不能结束剩余题目')
      const wholePageBatch = batch.collectionStyle === 'batch' && (discardRemaining || batch.candidates.some(candidate => wholePageSource(candidate)))
      if (batch.mode !== 'collect' || batch.collectionStyle !== 'manual_single' && !wholePageBatch) throw new ConflictException('此批次不能手动完成')
      if (batch.status !== 'draft') throw new ConflictException('批次已结束')
      if (batch.revision !== expectedRevision) throw new ConflictException('内容已更新，请重新加载')
      if (!discardRemaining && batch.candidates.some(candidate => needsRecordedAnswerReview(candidate, batch))) throw new ConflictException(reviewCorrectedAnswer)
      if (wholePageBatch) {
        const processed = new Set(batch.candidates.flatMap(candidatePageIds))
        const blockedRemaining = discardRemaining ? batch.candidates.some(candidate => candidate.status === 'recognizing')
          : batch.candidates.some(candidate => finishUnselected ? candidate.selected && candidate.status !== 'collected' : !wholePageResolved(candidate)) || batch.pages.some(page => !processed.has(page.id))
        if (batch.acquisitionStatus !== 'ended' || batch.pages.some(page => photoPageAgentView(page.agentState)?.status === 'running') || blockedRemaining) throw new ConflictException('请先逐题核对并处理所有页面')
        const remaining = batch.candidates.filter(candidate => candidate.status !== 'collected' && (!discardRemaining || candidate.wrongQuestionId === null && !candidate.savedQuestion))
        if (discardRemaining) await this.references?.cancel(tx, remaining.map(candidate => candidate.id))
        if (finishUnselected) for (const candidate of remaining) {
          const review = wholePageReview(candidate)
          if (discardRemaining || !candidate.selected) await tx.photoStudyCandidate.update({ where: { id: candidate.id }, data: { ...(review ? { review: { ...review, decision: 'excluded' } } : { status: 'excluded' }), ...(discardRemaining ? { selected: false } : {}), revision: { increment: 1 } } })
        }
      } else {
        if (!batch.candidates.some(candidate => candidate.status === 'collected')) throw new ConflictException('请先收录至少一道题')
        if (batch.candidates.some(candidate => candidate.status === 'recognizing' || (candidate.selected && candidate.status !== 'collected'))) throw new ConflictException('请先处理当前题目')
      }
      const changed = await tx.photoStudyBatch.updateMany({ where: { id, userId, revision: expectedRevision, status: 'draft', collectionStyle: batch.collectionStyle }, data: { status: 'completed', revision: { increment: 1 } } })
      if (changed.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      return this.view(await this.owned(userId, id, tx))
    })
  }
}
