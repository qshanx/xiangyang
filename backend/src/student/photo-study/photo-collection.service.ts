import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { StudentWrongQuestionAiAnalysisService, type UploadedWrongQuestionCard } from '../student-wrong-question-ai-analysis.service'
import { PHOTO_COLLECTION_OWNER, type PhotoCollectionOwner } from '../../learning-core/correction/public/v1'
import { createPhotoUploadedContent } from '../student-uploaded-wrong-question.service'
import { preservePhotoMapAfterReferenceEnrichment, type CoachingState } from '../question-coaching/question-coaching.service'
import { WrongQuestionAnalysisUnavailableError } from '../wrong-question-ai-errors'
import { privateKnowledgeTags } from '../uploaded-wrong-question-knowledge-matcher'
import type { CollectionCommand, CollectionResult, SolveView } from './photo-study.types'
import { PhotoReferenceService } from './photo-reference.service'
import { candidatePageIds, needsRecordedAnswerReview, wholePageResolved, wholePageReview, wholePageSource } from './photo-candidate-source'
import { PHOTO_CHOICE_ANSWER_ERROR, PHOTO_CHOICE_OPTIONS_ERROR, validPhotoChoiceAnswer, validPhotoChoiceOptions } from './photo-choice-options'

const canonicalJson = (value: any): any => Array.isArray(value) ? value.map(canonicalJson)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalJson(value[key])])) : value
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(canonicalJson(value))).digest('hex')
const validId = (id: string) => { if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new BadRequestException('编号无效') }
const validRequest = (id: string) => { if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) throw new BadRequestException('requestId 无效') }
const reviewAgain = '内容或目标错题本已更新，请重新加载并核对后再收录。'

@Injectable()
export class PhotoCollectionService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient, private readonly ai: StudentWrongQuestionAiAnalysisService,
    @Inject(PHOTO_COLLECTION_OWNER) private readonly owner: PhotoCollectionOwner, @Optional() private readonly references?: PhotoReferenceService) {}

  async collect(userId: number, batchId: string, input: CollectionCommand | string[], requestId: string): Promise<CollectionResult[]> {
    validId(batchId); validRequest(requestId)
    const legacy = Array.isArray(input)
    const command = legacy ? await this.legacyCommand(userId, batchId, input, requestId) : input
    if (!legacy) this.validCommand(command)
    const candidateIds = command.candidates.map(candidate => candidate.id)
    // Authorize the entire selection before any content/model work.
    const batch = await this.prisma.photoStudyBatch.findFirst({ where: { id: batchId, userId } })
    if (!batch) throw new NotFoundException('拍题批次不存在')
    const count = await this.prisma.photoStudyCandidate.count({ where: { id: { in: candidateIds }, batchId, batch: { userId } } })
    if (count !== candidateIds.length) throw new NotFoundException('题目不存在')
    this.validCommand(command)
    const fingerprint = digest(command)
    const operation = `batch:collect:${batchId}`
    // The manifest freezes the exact content and destination the student reviewed. Only successful item receipts are final.
    await this.prisma.$transaction(async tx => {
      await this.lockReceipt(tx, userId, operation, requestId)
      if (!await this.replay(tx, userId, operation, requestId, fingerprint)) {
        const current = await tx.photoStudyBatch.findFirst({ where: { id: batchId, userId }, select: { revision: true, targetNotebookId: true, candidates: { select: { id: true, revision: true } } } })
        if (!current) throw new NotFoundException('拍题批次不存在')
        if (current.revision !== command.expectedBatchRevision || current.targetNotebookId !== command.targetNotebookId
          || command.candidates.some(expected => current.candidates.find(candidate => candidate.id === expected.id)?.revision !== expected.expectedRevision)) throw new ConflictException(reviewAgain)
        await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint, result: command } })
      }
    })
    const results: CollectionResult[] = []
    for (const candidate of command.candidates) {
      try { results.push(await this.collectItem(userId, candidate.id, candidate.expectedRevision, requestId, fingerprint, command.targetNotebookId)) }
      catch (error) {
        const message = error instanceof BadRequestException || error instanceof ConflictException || error instanceof NotFoundException
          ? error.message : '收录未完成，请重试'
        results.push({ candidateId: candidate.id, wrongQuestionId: null, error: message })
      }
    }
    return results
  }

  private async collectItem(userId: number, candidateId: string, expectedRevision: number, requestId: string, fingerprint: string, targetNotebookId: number | null): Promise<CollectionResult> {
    const operation = `candidate:collect:${candidateId}`
    const initial = await this.ownedCandidate(userId, candidateId)
    const replay = await this.replay(this.prisma, userId, operation, requestId, fingerprint)
    if (replay) return replay as CollectionResult
    if (initial.wrongQuestionId || initial.status === 'superseded') throw new ConflictException(reviewAgain)
    if (needsRecordedAnswerReview(initial, initial.batch)) throw new ConflictException('请先核对纠正后的题目并确认录入')
    if (initial.revision !== expectedRevision) throw new ConflictException(reviewAgain)
    if (initial.batch.targetNotebookId !== targetNotebookId) throw new ConflictException(reviewAgain)
    if (initial.batch.status !== 'draft' || !initial.selected) throw new ConflictException('请先选择待收录题目')
    const book = targetNotebookId === null ? null : await this.prisma.studentWrongQuestionNotebook.findFirst({ where: { id: targetNotebookId, userId }, select: { id: true } })
    if (targetNotebookId !== null && !book) throw new NotFoundException('错题本不存在')
    if (initial.batch.contractVersion >= 2) {
      const verification = initial.verification as any
      if (initial.batch.acquisitionStatus !== 'ended' || !verification?.complete || !verification.structureConfirmed || verification.missing?.length || (initial.recognitionEvidence as any)?.complete === false) throw new ConflictException('请先核对完整题面和结构后再收录')
    }
    const pageReview = wholePageReview(initial)
    if (pageReview && (pageReview.decision !== 'collect' || pageReview.current.verdict !== 'wrong')) throw new ConflictException('请先核对并确认这道题需要收录')
    const card = this.card(initial)
    const cached = initial.solution as SolveView | null
    const binding = wholePageSource(initial) ? undefined : await this.references?.waitForReference(userId, candidateId)
    if (initial.status === 'source_ready' && !binding) throw new ConflictException('参考任务缺失，请重新识别')
    const reviewed = wholePageSource(initial) ? this.wholePageReference(initial) : binding ? await this.references!.requireReady(this.prisma, initial, binding) : await this.resolveReference(initial.batch.contractVersion, card, cached)
    if (!reviewed.correctAnswer?.trim() || !reviewed.analysis?.trim()) throw new ConflictException('解答未完成，请重试')
    Object.assign(card, reviewed)
    return this.prisma.$transaction(async tx => {
      await this.lockReceipt(tx, userId, operation, requestId)
      const replay = await this.replay(tx, userId, operation, requestId, fingerprint)
      if (replay) return replay as CollectionResult
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      const candidate = await this.ownedCandidate(userId, candidateId, tx)
      if (candidate.wrongQuestionId || candidate.status === 'superseded' || needsRecordedAnswerReview(candidate, candidate.batch)) throw new ConflictException(reviewAgain)
      if (candidate.revision !== expectedRevision || !candidate.selected) throw new ConflictException(reviewAgain)
      if (wholePageSource(candidate)) Object.assign(card, this.wholePageReference(candidate))
      if (binding) Object.assign(card, candidate.card, await this.references!.requireReady(tx, candidate, binding))
      // A concurrently completed explicit solve is the canonical review of this unchanged card.
      const completed = candidate.solution as SolveView | null
      if (completed && !wholePageSource(candidate)) Object.assign(card, { correctAnswer: completed.answer, analysis: completed.explanation })
      // Candidate before batch, matching teaching/edit lock order. Target changes fence the AI result.
      const claimed = await tx.photoStudyBatch.updateMany({ where: { id: candidate.batchId, userId, revision: initial.batch.revision, targetNotebookId, status: 'draft' }, data: { revision: { increment: 1 } } })
      if (claimed.count !== 1) throw new ConflictException(reviewAgain)
      if (await this.owner.findDuplicate({ userId, card }, tx)) throw new ConflictException('已有相同题目，请保留原记录并排除此候选')
      const question = await createPhotoUploadedContent(tx, userId, card, `photo-study:${candidateId}`)
      const wrong = await this.owner.create({ userId, notebookId: targetNotebookId, questionId: question.id, userAnswer: card.userAnswer || '', correctAnswer: card.correctAnswer,
        analysis: card.analysis, errorReason: card.errorReason || '待确认', remediation: card.remediation || '', difficulty: card.difficulty || 2,
        sourceVersion: digest({ card, regions: candidate.regions, ...(candidate.source ? { source: candidate.source } : {}) }), sourceContextRef: `photo-study:${candidateId}`, card: { ...card, ...(initial.batch.contractVersion >= 2 ? { enrollmentSource: 'user_confirmed', automaticGrading: 'not_performed', ...(pageReview ? { modelVerdict: pageReview.model.verdict, reviewedVerdict: pageReview.current.verdict } : {}) } : {}), knowledgeTags: await privateKnowledgeTags(tx, question.subjectId, card.knowledgePoints || []) } }, tx)
      await tx.photoStudyCandidate.update({ where: { id: candidateId }, data: { wrongQuestionId: wrong.id, status: 'collected', card,
        solution: { candidateId, revision: candidate.revision + 1, answer: card.correctAnswer, explanation: card.analysis }, revision: { increment: 1 } } })
      await this.fenceChangedContext(tx, userId, candidateId, candidate.card, card, initial.batch.contractVersion)
      const remaining = await tx.photoStudyCandidate.findMany({ where: { batchId: candidate.batchId, ...(initial.batch.contractVersion >= 2 ? { status: { not: 'superseded' } } : {}) }, select: { selected: true, status: true, regions: true, source: true, review: true } })
      const pages = await tx.photoStudyPage.findMany({ where: { batchId: candidate.batchId }, select: { id: true } })
      const processedPages = new Set(remaining.flatMap(candidatePageIds))
      if (initial.batch.collectionStyle !== 'manual_single' && remaining.every(item => item.selected && item.status !== 'collected' ? false : wholePageResolved(item) || (initial.batch.contractVersion < 2 && !item.selected)) && pages.every(page => processedPages.has(page.id))) {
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
    if (initial.revision !== expectedRevision || initial.batch.status === 'abandoned' || initial.status === 'superseded') throw new ConflictException('内容已更新，请重新加载')
    if (needsRecordedAnswerReview(initial, initial.batch)) throw new ConflictException('请先核对纠正后的题目并确认录入')
    const card = this.card(initial)
    const cached = initial.solution as SolveView | null
    const binding = wholePageSource(initial) ? undefined : await this.references?.waitForReference(userId, candidateId)
    if (initial.status === 'source_ready' && !binding) throw new ConflictException('参考任务缺失，请重新识别')
    const reviewed = wholePageSource(initial) ? this.wholePageReference(initial) : binding ? await this.references!.requireReady(this.prisma, initial, binding) : await this.resolveReference(initial.batch.contractVersion, card, cached)
    if (!reviewed.correctAnswer?.trim() || !reviewed.analysis?.trim()) throw new ConflictException('解答未完成，请重试')
    return this.prisma.$transaction(async tx => {
      await this.lockReceipt(tx, userId, operation, requestId)
      const replay = await this.replay(tx, userId, operation, requestId, fingerprint)
      if (replay) return replay as SolveView
      await tx.$queryRaw`SELECT id FROM "photo_study_candidates" WHERE id = ${candidateId}::uuid FOR UPDATE`
      if (binding) await tx.$queryRaw`SELECT id FROM "photo_study_batches" WHERE id = ${initial.batchId}::uuid FOR UPDATE`
      const candidate = await this.ownedCandidate(userId, candidateId, tx)
      if (candidate.revision !== expectedRevision || candidate.batch.status === 'abandoned' || candidate.status === 'superseded') throw new ConflictException('内容已更新，请重新加载')
      if (needsRecordedAnswerReview(candidate, candidate.batch)) throw new ConflictException('请先核对纠正后的题目并确认录入')
      const currentReference = wholePageSource(candidate) ? this.wholePageReference(candidate) : binding ? await this.references!.requireReady(tx, candidate, binding) : reviewed
      const completed = wholePageSource(candidate) ? null : candidate.solution as SolveView | null
      const result = { candidateId, revision: expectedRevision, answer: completed?.answer ?? currentReference.correctAnswer, explanation: completed?.explanation ?? currentReference.analysis }
      const card = { ...(candidate.card as any), correctAnswer: result.answer, analysis: result.explanation }
      // Mobile requests the explanation again after collection advances the revision.
      const status = binding && candidate.status === 'source_ready' ? { status: 'ready' } : {}
      const saved = await tx.photoStudyCandidate.updateMany({ where: { id: candidateId, revision: expectedRevision }, data: { solution: result, card, ...status } })
      if (saved.count !== 1) throw new ConflictException('内容已更新，请重新加载')
      await this.fenceChangedContext(tx, userId, candidateId, candidate.card, card, initial.batch.contractVersion)
      await tx.photoStudyReceipt.create({ data: { userId, operation, requestId, fingerprint, result } })
      return result
    })
  }

  private wholePageReference(candidate: { source?: unknown; regions: unknown; review?: unknown; card: unknown; status: string }) {
    const review = wholePageReview(candidate)
    if (!review || ['pending', 'excluded'].includes(review.decision) || !review.current.correctAnswer.trim() || !review.current.analysis.trim()) throw new ConflictException('请先核对参考答案和判定')
    if (!validPhotoChoiceAnswer(this.card(candidate), review.current.correctAnswer)) throw new ConflictException(PHOTO_CHOICE_ANSWER_ERROR)
    return { correctAnswer: review.current.correctAnswer, analysis: review.current.analysis }
  }

  private async resolveReference(contractVersion: number, card: UploadedWrongQuestionCard, cached: SolveView | null): Promise<{ correctAnswer: string; analysis: string }> {
    const saved = cached ? { correctAnswer: cached.answer, analysis: cached.explanation } : { correctAnswer: card.correctAnswer, analysis: card.analysis }
    if (!(contractVersion >= 2)) return cached ? saved : this.ai.reviewUploadedQuestion(card, true)
    const validChoice = validPhotoChoiceAnswer(card, saved.correctAnswer)
    if (saved.correctAnswer?.trim() && saved.analysis?.trim() && validChoice) return saved
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(new ConflictException('单次识别超过45秒，已完成结果已保留，请重试')), 45_000)
    try { return await this.ai.reviewPhotoStudyQuestion(card, abort.signal) }
    catch (error) {
      if (abort.signal.aborted) throw abort.signal.reason
      if (error instanceof WrongQuestionAnalysisUnavailableError && ['核对参考答案阶段：correctAnswer与options标签不匹配', '题面仍缺必要条件，请补拍或补录'].includes(error.message)) throw new ConflictException(error.message)
      throw error
    } finally { clearTimeout(timer) }
  }

  private async fenceChangedContext(tx: Prisma.TransactionClient, userId: number, candidateId: string, previous: unknown, current: UploadedWrongQuestionCard, contractVersion: number) {
    const old = previous as UploadedWrongQuestionCard
    if (old.correctAnswer !== current.correctAnswer || old.analysis !== current.analysis) {
      const session = contractVersion >= 2 ? await tx.photoStudySession.findFirst({ where: { userId, candidateId } }) : null
      const preserved = session?.coachingState ? preservePhotoMapAfterReferenceEnrichment(session.coachingState as unknown as CoachingState, old, current) : null
      // Invalidate in-flight writes; retain a still-current map when only its empty reference was enriched.
      const saved = await tx.photoStudySession.updateMany({ where: { userId, candidateId, ...(preserved ? { revision: session!.revision, coachingState: { equals: session!.coachingState as Prisma.InputJsonValue } } : {}) },
        data: { revision: { increment: 1 }, ...(preserved ? { coachingState: preserved as unknown as Prisma.InputJsonValue } : {}) } })
      if (preserved && saved.count !== 1) throw new ConflictException('学习进度已更新，请同步后再收录')
    }
  }

  private validCommand(command: CollectionCommand): asserts command is CollectionCommand {
    if (!command || typeof command !== 'object' || !Number.isSafeInteger(command.expectedBatchRevision) || command.expectedBatchRevision < 1
      || (command.targetNotebookId !== null && (!Number.isSafeInteger(command.targetNotebookId) || command.targetNotebookId < 1))
      || !Array.isArray(command.candidates) || !command.candidates.length || command.candidates.length > 100
      || new Set(command.candidates.map(candidate => candidate?.id)).size !== command.candidates.length) throw new BadRequestException('收录请求无效')
    for (const candidate of command.candidates) {
      validId(candidate?.id)
      if (!Number.isSafeInteger(candidate?.expectedRevision) || candidate.expectedRevision < 1) throw new BadRequestException('版本号无效')
    }
  }

  /** Existing in-process callers retain their old signature; the HTTP contract always supplies the reviewed manifest. */
  private async legacyCommand(userId: number, batchId: string, candidateIds: string[], requestId: string): Promise<CollectionCommand> {
    if (!Array.isArray(candidateIds) || !candidateIds.length || candidateIds.length > 100 || new Set(candidateIds).size !== candidateIds.length) throw new BadRequestException('请选择题目')
    candidateIds.forEach(validId)
    const operation = `batch:collect:${batchId}`
    const receipt = await this.prisma.photoStudyReceipt.findUnique({ where: { userId_operation_requestId: { userId, operation, requestId } } })
    if (this.isCommand(receipt?.result)) {
      const command = receipt!.result as unknown as CollectionCommand
      if (command.candidates.length !== candidateIds.length || command.candidates.some((candidate, index) => candidate.id !== candidateIds[index])) throw new ConflictException('请求编号已用于其他内容')
      return command
    }
    const batch = await this.prisma.photoStudyBatch.findFirst({ where: { id: batchId, userId }, include: { candidates: { select: { id: true, revision: true } } } })
    if (!batch) throw new NotFoundException('拍题批次不存在')
    const revisions = new Map(batch.candidates.map(candidate => [candidate.id, candidate.revision]))
    return { expectedBatchRevision: batch.revision, targetNotebookId: batch.targetNotebookId, candidates: candidateIds.map(id => ({ id, expectedRevision: revisions.get(id) || 0 })) }
  }

  private isCommand(value: unknown): value is CollectionCommand {
    const command = value as CollectionCommand
    return !!command && typeof command === 'object' && Number.isSafeInteger(command.expectedBatchRevision)
      && (command.targetNotebookId === null || Number.isSafeInteger(command.targetNotebookId)) && Array.isArray(command.candidates)
  }

  private async ownedCandidate(userId: number, id: string, tx: Prisma.TransactionClient | PrismaClient = this.prisma) {
    const candidate = await tx.photoStudyCandidate.findFirst({ where: { id, batch: { userId } }, include: { batch: true } })
    if (!candidate) throw new NotFoundException('题目不存在')
    return candidate
  }

  private card(candidate: { card: unknown; status: string }): UploadedWrongQuestionCard {
    const card = candidate.card as UploadedWrongQuestionCard
    if (!['ready', 'source_ready', 'collected'].includes(candidate.status) || !card || typeof card.title !== 'string' || !card.title.trim() || !card.type || !Array.isArray(card.options)) throw new ConflictException('请先完成题目识别')
    if (!validPhotoChoiceOptions(card.options)) throw new ConflictException(PHOTO_CHOICE_OPTIONS_ERROR)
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
