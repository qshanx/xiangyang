import { QuestionCoachingService, newCoaching, readCoaching, uploadedQuestionContext, type CoachingState, type CoachingEvaluation } from './question-coaching/question-coaching.service'
import { PrismaQuestionCoachingStore } from './question-coaching/prisma-question-coaching.store'
import { recordAiCall, type CallObservation } from '../ai-models/ai-call-metrics'
import { clientLatency } from './wrong-question-latency'
import { WrongQuestionConversationSession, type ConversationStream } from './wrong-question-conversation'
import { createUploadedWrongQuestion, saveUploadedCoaching, recordUploadedPracticeResult, saveUploadedCoachCard, saveUploadedKnowledgeTags, finishUploadedKnowledgeTagRecognition, IMAGE_FIRST_WRONG_QUESTION_TITLE } from '../learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { BadRequestException, ConflictException, Inject, Injectable, Optional, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import type { Prisma, PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { readFile } from 'node:fs/promises'
import sharp = require('sharp')
import { sourceImageData, validatedSourceImageData } from './wrong-question-source-image'
import type { SourceImagePurpose } from './question-coaching/question-coaching.store'
import type { RecognitionPreview } from './wrong-question-recognition-preview'
import { StudentWrongQuestionAiAnalysisService, type UploadedWrongQuestionCard, type UploadedWrongQuestionVariant } from './student-wrong-question-ai-analysis.service'
import { readTeachBack, TEACH_BACK_PROTOCOL_VERSION, TEACH_BACK_QUOTE_KEYS, type WrongQuestionTeachBack } from './wrong-question-teachback-assessment'
import { normalizeAnswer } from '../common/answer-normalization'
import { privateKnowledgeTags } from './uploaded-wrong-question-knowledge-matcher'
import { resolvePhotoSubject } from './photo-study/photo-subject'
import { readablePhotoText } from './photo-study/photo-recognition-text'

type UploadedImage = { path: string; filename: string; originalname: string; mimetype: string; size: number }
type RecognizedUpload = { draftId: number; recognized: UploadedWrongQuestionCard; warnings: string[] }
export type UploadedWrongQuestionUploadStreamEvent =
  | { type: 'first_content' }
  | { type: 'preview'; preview: RecognitionPreview }
  | { type: 'completed'; result: RecognizedUpload }
export type UploadedWrongQuestionLearningMapStreamEvent =
  | { type: 'answer_preview'; content: string }
  | { type: 'first_content' }
  | { type: 'delta'; content: string }
  | { type: 'completed'; result: Awaited<ReturnType<StudentUploadedWrongQuestionService['coaching']>> }
/** Existing upload/coaching entry; natural conversations share the correction lifecycle. */
@Injectable()
export class StudentUploadedWrongQuestionService {
  private readonly logger = new Logger(StudentUploadedWrongQuestionService.name)
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly coach: StudentWrongQuestionAiAnalysisService,
    @Optional() common?: QuestionCoachingService,
  ) {
    this.conversations = new WrongQuestionConversationSession(prisma, coach)
    this.common = common || new QuestionCoachingService(new PrismaQuestionCoachingStore(prisma, {
      save: async (userId, id, expected, next, transaction) => {
        const result = await saveUploadedCoaching((transaction || prisma) as any, { id, userId }, { expected: expected as any, next: next as any })
        if (!result.count) throw new ConflictException('学习进度已更新，请同步后继续')
        return result.coachingState as any
      },
    }, this.conversations), coach)
  }
  private readonly common: QuestionCoachingService
  private async requireLegacyTarget(userId: number, id: number) {
    if (await this.prisma.photoStudyCandidate?.findFirst({ where: { wrongQuestionId: id, batch: { userId } }, select: { id: true } })) throw new ConflictException('此题使用拍题四步辅导，请返回当前学习会话')
  }
  private readonly conversations: WrongQuestionConversationSession

  async saveKnowledgeTags(userId: number, id: number, expectedCard: Prisma.JsonValue | null, expectedUpdatedAt: Date, tags: Prisma.InputJsonObject & { labels: string[] }) {
    const saved = await saveUploadedKnowledgeTags(this.prisma, { id, userId }, { expectedCard, expectedUpdatedAt, tags })
    if (saved.count !== 1) throw new ConflictException('题目已更新，请刷新后重试')
  }

  /** Shared by explicit recognition and missing-only upload/backfill; never writes the catalog. */
  async recognizeKnowledgeTags(userId: number, id: number, expectedRevision?: number) {
    const row = await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, include: { question: { select: { subjectId: true } } } })
    if (!row) throw new NotFoundException('错题记录不存在')
    const card = row.uploadCoachCard as Record<string, any> | null
    const previous = card?.knowledgeTags
    const revision = Number(previous?.revision) || 0
    // An omitted revision means automatic enrichment, never an explicit replacement.
    if (expectedRevision === undefined && (revision > 0 || (await privateKnowledgeTags(this.prisma, null, card?.knowledgePoints || [])).labels.length)) return 'preserved' as const
    if (expectedRevision !== undefined && revision !== expectedRevision) throw new ConflictException('标签已更新，请刷新后重试')
    const image = await this.sourceImage(userId, id)
    let recognized: UploadedWrongQuestionCard
    try { recognized = await this.coach.recognizePhotoStudyQuestionImage(image) }
    catch { throw new ServiceUnavailableException('知识点识别暂未完成，原标签已保留，请稍后重试或手动编辑') }
    const tags = await privateKnowledgeTags(this.prisma, row.question.subjectId, recognized.knowledgePoints || [], revision + 1)
    // Display-only metadata stays private and cannot change scoring or coaching context.
    const recognizedQuestion = { title: recognized.title, subject: recognized.subject, type: recognized.type, options: recognized.options }
    const imageFirst = row.sourceContextRef?.startsWith('conversation-upload:')
    const readableTitle = recognized.recognitionEvidence?.complete
      && readablePhotoText(recognized.title) && recognized.title !== '题干未拍到，请补拍'
      && recognized.title !== IMAGE_FIRST_WRONG_QUESTION_TITLE
    if (!tags.labels.length) {
      if (expectedRevision === undefined && card?.knowledgeTagRecognition === 'pending' && (!card.title || card.title === IMAGE_FIRST_WRONG_QUESTION_TITLE)
        && imageFirst && readableTitle) {
        await finishUploadedKnowledgeTagRecognition(this.prisma, { id, userId }, {
          expectedCard: row.uploadCoachCard!, expectedUpdatedAt: row.updatedAt, status: 'failed', recognizedQuestion,
        })
      }
      throw new ServiceUnavailableException('没有识别到可靠知识点，原标签已保留，可手动编辑')
    }
    await this.saveKnowledgeTags(userId, id, row.uploadCoachCard, row.updatedAt, {
      ...tags,
      recognizedAt: new Date().toISOString(),
      recognizedQuestion: imageFirst && !readableTitle && previous?.recognizedQuestion ? previous.recognizedQuestion : recognizedQuestion,
    })
    return 'recognized' as const
  }

  private collectionTimer?: ReturnType<typeof setInterval>
  private collecting = false
  private recognizingTags?: Promise<void>
  onModuleInit() { this.collectionTimer = setInterval(() => { void this.collectConversations(); void this.collectKnowledgeTags() }, 30_000); this.collectionTimer.unref() }
  onModuleDestroy() { if (this.collectionTimer) clearInterval(this.collectionTimer) }
  async collectConversations() {
    if (this.collecting) return
    this.collecting = true
    try { await this.conversations.collectDue() }
    catch { this.logger.warn('错题后台整理暂未完成，持久任务将重试') }
    finally { this.collecting = false }
  }

  collectKnowledgeTags(): Promise<void> {
    return this.recognizingTags ??= this.runKnowledgeTags().finally(() => { this.recognizingTags = undefined })
  }

  private async runKnowledgeTags() {
    try {
      const pending = await this.prisma.wrongQuestion.findMany({ where: { sourceType: 'student_upload', uploadCoachCard: { path: ['knowledgeTagRecognition'], equals: 'pending' } }, orderBy: { id: 'asc' }, take: 3 })
      for (const row of pending) {
        let status = 'failed'
        try { status = await this.recognizeKnowledgeTags(row.userId, row.id) }
        catch { this.logger.warn('原图已保存，知识点识别未完成，可稍后重试') }
        // Mark this attempt finished only if no other writer changed the snapshot.
        // A crash before here leaves a durable pending record for the next scan.
        await finishUploadedKnowledgeTagRecognition(this.prisma, { id: row.id, userId: row.userId }, { expectedCard: row.uploadCoachCard!, expectedUpdatedAt: row.updatedAt, status })
      }
    } catch { this.logger.warn('知识点后台任务暂未完成，将在下次扫描重试') }
  }

  /** Save private source evidence before any model call. Same upload request replays one record. */
  async startImageConversation(userId: number, image: UploadedImage, body: any) {
    const data = await readFile(image.path)
    const result = await this.prisma.$transaction(tx => this.saveImageConversation(tx, userId, { mimeType: image.mimetype, data }, body))
    void this.collectKnowledgeTags()
    return result
  }

  /** Reuse the original image-first entry inside a caller's atomic handoff. */
  async saveImageConversation(tx: Prisma.TransactionClient, userId: number, image: { mimeType: string; data: Buffer }, body: any) {
    if (typeof body?.requestId !== 'string' || !/^[-a-zA-Z0-9]{8,80}$/.test(body.requestId) || typeof body.userAnswer !== 'string' || body.userAnswer.length > 4000) throw new BadRequestException('上传请求格式不正确')
    const notebookId = body.notebookId === undefined ? undefined : Number(body.notebookId)
    if (notebookId !== undefined && (!/^[1-9]\d*$/.test(String(body.notebookId)) || !Number.isSafeInteger(notebookId) || notebookId > 2147483647)) throw new BadRequestException('错题本格式不正确')
    const source = await validatedSourceImageData(image.mimeType, image.data)
    const ref = `conversation-upload:${body.requestId}`
    // Keep the original target immutable even after the learner moves the question.
    const targetRef = notebookId === undefined ? ref : `${ref}:n${notebookId}`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userId}:${ref}`}))`
    const existing = await tx.wrongQuestion.findFirst({ where: { userId, OR: [{ sourceContextRef: ref }, { sourceContextRef: { startsWith: `${ref}:n` } }] }, include: { sourceImage: true } })
    if (existing) {
      if (existing.sourceContextRef !== targetRef || existing.sourceImage?.sha256 !== source.sha256 || existing.userAnswer !== body.userAnswer) throw new ConflictException('上传请求内容已变化')
      return { wrongQuestionId: existing.id, startCoaching: true }
    }
    if (notebookId !== undefined && !await tx.studentWrongQuestionNotebook.findFirst({ where: { id: notebookId, userId }, select: { id: true } })) throw new NotFoundException('错题本不存在')
    const bank = await publicBank(tx, userId)
    const question = await tx.question.create({ data: { questionBankId: bank.id, createdById: userId, title: IMAGE_FIRST_WRONG_QUESTION_TITLE, type: 'short_answer', content: {}, correctAnswer: '', status: 0, reviewStatus: 'pending_review', sourceLabel: '学生上传', sourceRef: ref } })
    const wrong = await createUploadedWrongQuestion(tx, { userId, questionId: question.id, notebookId, sourceContextRef: targetRef, userAnswer: body.userAnswer, correctAnswer: '', errorReason: '待核对', remediation: '', analysis: '', difficulty: 1, sourceVersion: source.sha256, card: { knowledgeTagRecognition: 'pending' }, coaching: newCoaching() })
    await tx.studentWrongQuestionSourceImage.create({ data: { ...source, wrongQuestionId: wrong.id } })
    return { wrongQuestionId: wrong.id, startCoaching: true }
  }

  async saveConversationImage(userId: number, id: number, image: UploadedImage, body: any) {
    await this.conversations.requireTarget(userId, id)
    if (typeof body?.requestId !== 'string' || !/^[-a-zA-Z0-9]{8,80}$/.test(body.requestId)) throw new BadRequestException('图片请求格式不正确')
    const source = await validatedSourceImageData(image.mimetype, await readFile(image.path))
    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`conversation-image:${userId}:${id}`}))`
      const row = await tx.wrongQuestion.findFirst({ where: { id, userId } })
      if (!row) throw new NotFoundException('错题不存在')
      const state = row.coachingState as any || newCoaching()
      const old = state.imageUploads?.find((item: any) => item.requestId === body.requestId)
      if (old) { if (old.sha256 !== source.sha256) throw new ConflictException('图片内容已变化'); return { imageId: old.imageId } }
      const saved = await tx.wrongQuestionCoachingImage.create({ data: { wrongQuestionId: id, mimeType: source.mimeType, data: source.data } })
      const next = { ...state, imageUploads: [...(state.imageUploads || []), { requestId: body.requestId, imageId: saved.id, sha256: source.sha256 }] }
      if (!(await saveUploadedCoaching(tx, { id, userId }, { expected: row.coachingState, next })).count) throw new ConflictException('学习记录正在更新，请重试上传')
      return { imageId: saved.id }
    })
  }

  async recognize(userId: number, image: UploadedImage) {
    const source = await validatedSourceImageData(image.mimetype, await readFile(image.path))
    const recognized = await this.coach.recognizeUploadedQuestionImage({ mimeType: source.mimeType, data: source.data })
    return this.createRecognizedDraft(userId, recognized, source)
  }

  /** Buffers model output in the coach and writes the private draft only after it validates. */
  async *recognizeStream(userId: number, image: UploadedImage, signal?: AbortSignal): AsyncIterable<UploadedWrongQuestionUploadStreamEvent> {
    const uploaded = await validatedSourceImageData(image.mimetype, await readFile(image.path))
    for await (const event of this.coach.recognizeUploadedQuestionImageStream(uploaded, signal)) {
      if (signal?.aborted) return
      if (event.type === 'first_content' || event.type === 'preview') {
        yield event
        continue
      }
      yield { type: 'completed', result: await this.createRecognizedDraft(userId, event.recognized, uploaded) }
    }
  }

  private async createRecognizedDraft(userId: number, recognized: UploadedWrongQuestionCard, source: ReturnType<typeof sourceImageData>): Promise<RecognizedUpload> {
    // Lock the same draft row as confirm. FK cascade removes its expired image;
    // a concurrent successful confirm changes status and must not lose its source.
    await this.prisma.studentUploadedWrongQuestionDraft.deleteMany({ where: { status: 'recognized', expiresAt: { lt: new Date() } } })
    const draft = await this.prisma.$transaction(async tx => {
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000)
      const draft = await tx.studentUploadedWrongQuestionDraft.create({ data: { userId, recognized, expiresAt }, select: { id: true } })
      await (tx as any).studentWrongQuestionSourceImage.create({ data: { ...source, draftId: draft.id, expiresAt } })
      return draft
    })
    return { draftId: draft.id, recognized, warnings: [] }
  }

  async confirm(userId: number, body: unknown) {
    const input = confirmation(body)
    // Read the owned immutable draft first. AI verification must not hold a write transaction.
    const draftQuery = { where: { id: input.draftId, userId, status: 'recognized', expiresAt: { gt: new Date() } }, include: { sourceImage: { select: { id: true } } } }
    const initial = await (this.prisma as any).$transaction((tx: any) => tx.studentUploadedWrongQuestionDraft.findFirst(draftQuery))
    if (!initial) throw new NotFoundException('错题识别卡已失效，请重新上传')
    const card = validCard(initial.recognized)
    const originalQuestion = JSON.stringify([card.title, card.options, card.diagramDescription || ''])
    if (input.title !== undefined) card.title = input.title
    if (input.options !== undefined) card.options = input.options
    if (input.userAnswer !== undefined) card.userAnswer = input.userAnswer
    if (input.diagramDescription !== undefined) card.diagramDescription = input.diagramDescription
    validateConfirmedQuestion(card)
    const changed = originalQuestion !== JSON.stringify([card.title, card.options, card.diagramDescription || ''])
    const answerLabels = String(card.correctAnswer || '').split(/[,，、\s]+/).filter(Boolean)
    const choiceAnswerInvalid = ['choice', 'single_choice', 'multiple_choice'].includes(card.type) && (!answerLabels.length || (card.type !== 'multiple_choice' && answerLabels.length !== 1) || answerLabels.some(label => !card.options.some(option => option.label === label)))
    if (changed || !card.correctAnswer || choiceAnswerInvalid) {
      try { Object.assign(card, await this.coach.reviewUploadedQuestion(card)) }
      catch { throw new ServiceUnavailableException('暂时无法核验修改后的题目，修改已保留，请检查题干和选项后重试保存') }
      card.variants = []; card.stepHints = []; card.pitfalls = []; card.errorReason = '待确认'; card.remediation = ''
    } else if (card.userAnswer !== initial.recognized.userAnswer) {
      card.errorReason = '待确认'; card.pitfalls = []; card.remediation = ''
    }
    return (this.prisma as any).$transaction(async (tx: any) => {
      const draft = await tx.studentUploadedWrongQuestionDraft.findFirst({ ...draftQuery, where: { ...draftQuery.where, expiresAt: { gt: new Date() } } })
      if (!draft || JSON.stringify(draft.recognized) !== JSON.stringify(initial.recognized)) throw new NotFoundException('错题识别卡已失效，请重新上传')
      const claimed = await tx.studentUploadedWrongQuestionDraft.updateMany({ where: { id: draft.id, userId, status: 'recognized', expiresAt: { gt: new Date() } }, data: { status: 'confirming' } })
      if (claimed.count !== 1) throw new NotFoundException('错题识别卡已失效，请重新上传')
      const subject = await resolvePhotoSubject(tx, card.subject)
      const bank = await publicBank(tx, userId, subject?.id)
      const knowledgePointLabels = card.knowledgePoints
      const original = await createQuestion(tx, bank.id, userId, card, { sourceLabel: '学生上传', sourceRef: 'student-uploaded:pending', subjectId: subject?.id, knowledgePointLabels })
      const wrong = await createUploadedWrongQuestion(tx, {
        userId, questionId: original.id, userAnswer: card.userAnswer, correctAnswer: card.correctAnswer,
        errorReason: card.errorReason, remediation: card.remediation, analysis: card.analysis, difficulty: card.difficulty,
        sourceVersion: questionHash(card), card: { ...card, knowledgeTags: await privateKnowledgeTags(tx, subject?.id ?? null, card.knowledgePoints || []) }, coaching: newCoaching([uploadedQuestionContext(card)]),
      })
      const moved = await tx.studentWrongQuestionSourceImage.updateMany({ where: { draftId: draft.id }, data: { draftId: null, wrongQuestionId: wrong.id, expiresAt: null } })
      if (draft.sourceImage && moved.count !== 1) throw new ConflictException('原图保存未完成，请重试确认')
      await tx.question.update({ where: { id: original.id }, data: { sourceRef: `student-uploaded:${wrong.id}` } })
      const variants = await Promise.all(card.variants.map(item => createQuestion(tx, bank.id, userId, item, { sourceLabel: '学生上传 · 变式训练', sourceRef: `wrong-question:${wrong.id}`, subjectId: subject?.id, knowledgePointLabels })))
      if (variants.length) await tx.studentUploadedWrongQuestionTrainingSet.create({ data: { wrongQuestionId: wrong.id, userId, attempt: 1, questionIds: variants.map(item => item.id), status: 'active' } })
      await tx.studentUploadedWrongQuestionDraft.update({ where: { id: draft.id }, data: { status: 'confirmed' } })
      await tx.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: { increment: 1 + variants.length } } })
      return { wrongQuestionId: wrong.id, trainingAttempt: variants.length ? 1 : null }
    })
  }

  async training(userId: number, wrongQuestionId: number) {
    const set = await (this.prisma as any).studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId, status: 'active' }, orderBy: { attempt: 'desc' } })
    if (!set) throw new NotFoundException('当前没有待完成的变式训练')
    return { attempt: set.attempt, questions: await this.questions(set.questionIds) }
  }

  private async ownedQuestion(userId: number, id: number) {
    const row = await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, include: { user: { select: { studentProfile: { select: { grade: { select: { name: true } } } } } }, question: { include: { options: { orderBy: { sortOrder: 'asc' } }, subject: true, knowledgePoints: { include: { knowledgePoint: true } } } } } })
    if (!row) throw new NotFoundException('错题不存在')
    return row
  }

  async coaching(userId: number, id: number) { return this.common.coaching(userId, { kind: 'wrong-question', id }) }

  private learningReference(row: any) {
    return { title: row.question.title, type: row.question.type, options: row.question.options.map(({ label, content }: any) => ({ label, content })), originalAnswer: row.userAnswer, correctAnswer: row.correctAnswer, analysis: row.question.analysis, subject: row.question.subject?.name, grade: row.user?.studentProfile?.grade?.name || null, difficulty: row.difficulty, knowledgePoints: row.question.knowledgePoints.map((item: any) => item.knowledgePoint.name), savedCard: row.uploadCoachCard ? { stepHints: row.uploadCoachCard.stepHints, pitfalls: row.uploadCoachCard.pitfalls, knowledgePoints: row.uploadCoachCard.knowledgePoints, diagramDescription: row.uploadCoachCard.diagramDescription, diagram: row.uploadCoachCard.diagram } : null }
  }

  async prepareLearningMap(userId: number, id: number) { return this.common.prepareLearningMap(userId, { kind: 'wrong-question', id }) }

  /** Streams uncommitted display text, then saves and publishes the verified map once. */
  async *prepareLearningMapStream(userId: number, id: number, signal?: AbortSignal, componentVersion?: string): AsyncIterable<UploadedWrongQuestionLearningMapStreamEvent> { yield* this.common.prepareLearningMapStream(userId, { kind: 'wrong-question', id }, signal, undefined, componentVersion) }

  /** Adds an illustration to an existing text-only map without regenerating its explanation. */
  async prepareLearningMapDiagram(userId: number, id: number) { return this.common.prepareLearningMapDiagram(userId, { kind: 'wrong-question', id }) }

  async learningHistory(userId: number, id: number) { return this.common.learningHistory(userId, { kind: 'wrong-question', id }) }

  async coachingMessageImage(userId: number, id: number, imageId: number) { return this.common.coachingMessageImage(userId, { kind: 'wrong-question', id }, imageId) }

  async coachingImage(userId: number, id: number, file: UploadedImage, body: any) { return this.common.coachingImage(userId, { kind: 'wrong-question', id }, file, body) }

  recordConversationLatency(row: CallObservation) { void recordAiCall(this.prisma, row) }

  async recordClientLatency(userId: number, id: number, body: unknown) {
    const data = clientLatency(body)
    if (!await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, select: { id: true } })) throw new NotFoundException('错题不存在')
    this.recordConversationLatency({ operation: `wrongbook_client_${data.stage}`, modelCode: String(data.messageKind), provider: 'internal', route: 'provider_default', streaming: true,
      outcome: data.outcome === 'success' ? 'success' : data.outcome === 'cancelled' ? 'cancelled' : 'failed', elapsedMs: Number(data.elapsedMs), firstContentMs: data.firstContentMs as number | null, details: { ...data, wrongQuestionId: id } })
    return { accepted: true }
  }

  async learningAction(userId: number, id: number, body: any, stream?: ConversationStream) {
    return this.common.learningAction(userId, { kind: 'wrong-question', id }, body, stream)
  }

  async prepareSinglePractice(userId: number, id: number) {
    await this.requireLegacyTarget(userId, id)
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    if (state.phase !== 'practice') throw new BadRequestException('请先进入变式练习')
    const existing = await this.prisma.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId: id }, orderBy: { attempt: 'desc' } })
    if (existing?.status === 'active' || existing?.status === 'mastered') return this.coaching(userId, id)
    const history = await this.learningHistory(userId, id)
    const variant = await this.coach.generateSingleVariant({ question: this.learningReference(row), messages: state.messages.slice(-30), previousPractice: history.practices })
    const priorTitles = history.practices.flatMap(set => set.results.map(item => item.title))
    if ([row.question.title, ...priorTitles].some(title => title && normalizeAnswer(title) === normalizeAnswer(variant.title))) throw new ServiceUnavailableException('新题与已做题重复，请重新生成')
    await this.prisma.$transaction(async tx => {
      const claimed = await saveUploadedCoaching(tx, { id, userId }, { expected: row.coachingState, next: { ...state, version: state.version + 1 } as any })
      if (claimed.count !== 1) throw new ConflictException('学习进度已更新，请同步后继续')
      const bank = await publicBank(tx, userId, row.question.subjectId || undefined)
      const question = await createQuestion(tx, bank.id, userId, variant, { sourceLabel: '错题辅导 · 单题变式', sourceRef: `wrong-question:${id}`, subjectId: row.question.subjectId, knowledgePointId: row.question.knowledgePointId, chapterId: row.question.chapterId, knowledgePointLabels: (row.uploadCoachCard as any)?.knowledgePoints || [] })
      await tx.studentUploadedWrongQuestionTrainingSet.create({ data: { wrongQuestionId: id, userId, attempt: (existing?.attempt || 0) + 1, questionIds: [question.id], status: 'active' } })
      await tx.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: { increment: 1 } } })
    })
    return this.coaching(userId, id)
  }

  async answerSinglePractice(userId: number, id: number, body: any) {
    await this.requireLegacyTarget(userId, id)
    learningCommand(body)
    if (!Number.isSafeInteger(body.attempt) || body.attempt < 1 || !Number.isSafeInteger(body.questionId) || typeof body.answer !== 'string' || !body.answer.trim() || body.answer.length > 4000) throw new BadRequestException('请填写当前题的答案')
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    const set = await this.prisma.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId: id, attempt: body.attempt } })
    const result = Array.isArray(set?.submittedAnswers) ? (set!.submittedAnswers as any[])[0] : null
    if (result?.requestId === body.requestId) {
      if (result.answer !== body.answer.trim() || result.questionId !== body.questionId || result.version !== body.version) throw new ConflictException('请求内容已变化')
      return this.coaching(userId, id)
    }
    if (state.version !== body.version) throw new ConflictException('学习进度已更新，请同步后继续')
    if (state.phase !== 'practice' || set?.status !== 'active' || questionIds(set.questionIds)[0] !== body.questionId) throw new ConflictException('请提交当前变式题，不要重复提交旧题')
    const question = await this.prisma.question.findFirst({ where: { id: body.questionId }, include: { options: true } })
    if (!question) throw new NotFoundException('当前题目不存在')
    const assessment = await this.coach.assessVariant({ title: question.title, type: question.type, correctAnswer: question.correctAnswer, analysis: question.analysis, options: question.options.map(({ label, content }) => ({ label, content })) }, body.answer.trim())
    const diagram = (question.content as any)?.diagram
    const saved = { questionId: question.id, title: question.title, options: question.options.map(({ label, content }) => ({ label, content })), answer: body.answer.trim(), correct: assessment.correct, correctAnswer: question.correctAnswer, analysis: `${assessment.feedback}\n\n${question.analysis || ''}`, ...(diagram ? { diagram } : {}), requestId: body.requestId, version: body.version }
    await this.prisma.$transaction(async tx => {
      const feedback = assessment.correct ? '这道变式答对了，本轮练习结束，不再要求后续题。之后还要复习验证。' : `这道题需要再检查：${assessment.feedback}。请对照解析，准备好后再做一道同类新题。`
      const updated = await recordUploadedPracticeResult(tx, { id, userId }, { correct: assessment.correct, fiveQuestionTraining: false, coaching: { expected: row.coachingState, next: { ...state, version: state.version + 1, phase: assessment.correct ? 'review' : 'practice', messages: [...state.messages, { role: 'assistant', content: feedback }] } as any } })
      if (updated.count !== 1) throw new ConflictException('学习进度已更新，请同步后继续')
      const claimed = await tx.studentUploadedWrongQuestionTrainingSet.updateMany({ where: { id: set.id, status: 'active' }, data: { status: assessment.correct ? 'mastered' : 'retry_required', submittedAnswers: [saved] as any } })
      if (claimed.count !== 1) throw new ConflictException('本轮结果已更新，请同步后继续')
    })
    return this.coaching(userId, id)
  }

  async sourceImage(userId: number, id: number, purpose?: SourceImagePurpose) {
    if (await this.prisma.photoStudyCandidate?.findFirst({ where: { wrongQuestionId: id, batch: { userId } }, select: { id: true } })) return this.common.sourceImage(userId, { kind: 'wrong-question', id }, purpose)
    await this.ownedQuestion(userId, id)
    const source = await (this.prisma as any).studentWrongQuestionSourceImage.findFirst({ where: { wrongQuestionId: id }, select: { mimeType: true, data: true, sha256: true } })
    if (!source) throw new NotFoundException('这道题尚未保留原图，请补传原图')
    const checked = sourceImageData(source.mimeType, Buffer.from(source.data))
    if (checked.sha256 !== source.sha256) throw new BadRequestException('原图校验失败，请联系老师')
    return checked
  }

  private readonly thumbnails = new Map<string, { data: Buffer; etag: string; expiresAt: number }>()

  async thumbnail(userId: number, id: number) {
    // Check ownership and source versions on every request, including cache hits.
    // Only read metadata here; cached previews never reread or crop the full page.
    const row = await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, select: {
      sourceImage: { select: { sha256: true } },
      photoStudyCandidate: { select: { id: true, revision: true, regions: true, source: true, batch: { select: { userId: true, mode: true, pages: { select: { id: true, sha256: true }, orderBy: { id: 'asc' } } } } } },
    } })
    if (!row || (row.photoStudyCandidate && row.photoStudyCandidate.batch.userId !== userId)) throw new NotFoundException('错题图片不存在')
    if (!row.sourceImage && !row.photoStudyCandidate) throw new NotFoundException('这道题尚未保留原图')
    const key = createHash('sha256').update(JSON.stringify([userId, id, row])).digest('hex')
    const now = Date.now()
    for (const [cachedKey, value] of this.thumbnails) if (value.expiresAt <= now) this.thumbnails.delete(cachedKey)
    const cached = this.thumbnails.get(key)
    if (cached) return cached
    const source = await this.sourceImage(userId, id, 'wrong-book-preview')
    const data = await sharp(source.data, { limitInputPixels: 40_000_000 }).rotate().resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true }).webp({ quality: 75 }).toBuffer()
    const result = { data, etag: `"${createHash('sha256').update(key).update(data).digest('hex')}"`, expiresAt: now + 300_000 }
    // Bound both entry count and retained bytes (at most 16 MiB per process).
    if (data.length <= 256 * 1024) {
      if (this.thumbnails.size >= 64) this.thumbnails.delete(this.thumbnails.keys().next().value!)
      this.thumbnails.set(key, result)
    }
    return result
  }

  async supplementSourceImage(userId: number, id: number, image: UploadedImage) {
    await this.requireLegacyTarget(userId, id)
    await this.ownedQuestion(userId, id)
    const source = await validatedSourceImageData(image.mimetype, await readFile(image.path))
    try {
      await (this.prisma as any).studentWrongQuestionSourceImage.create({ data: { ...source, wrongQuestionId: id } })
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('这道题已有原图，请刷新查看')
      throw error
    }
    return this.coaching(userId, id)
  }

  async coachMessage(userId: number, id: number, body: any) {
    await this.requireLegacyTarget(userId, id)
    if (!body || typeof body !== 'object' || !Number.isSafeInteger(body.version) || typeof body.requestId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(body.requestId) || typeof body.message !== 'string' || !body.message.trim() || body.message.length > 4000) throw new BadRequestException('请填写你的思路（不超过4000字）')
    const row = await this.ownedQuestion(userId, id)
    const state = readCoaching(row.coachingState)
    const previous = state.messages.find(item => item.requestId === body.requestId)
    if (previous) { if (previous.content !== body.message.trim()) throw new ConflictException('本次请求内容已变化，请重新发送'); return this.coaching(userId, id) }
    if (state.version !== body.version) throw new ConflictException('学习进度已更新，请刷新后继续')
    if (state.phase === 'review') throw new BadRequestException('本轮练习已完成，请填写学习反思')
    const messages: CoachingState['messages'] = [...state.messages, { role: 'user', content: body.message.trim(), requestId: body.requestId }]
    const compactAnswer = normalizeAnswer(body.message.replace(/^(我的答案是|答案是|答案选|我选|选|结果是)\s*/, '').replace(/[，。！？、,!！?]/g, ''))
    const answerOnly = [row.correctAnswer, ...row.question.options.flatMap(option => [option.label, option.content])].some(answer => answer && normalizeAnswer(answer) === compactAnswer)
    const acknowledgementOnly = /^(嗯|哦|好|好的|懂了|我懂了|明白了|我明白了|会了|我会了|知道了|我知道了|继续|开始|跳过|ok|yes)+$/i.test(body.message.replace(/[\s，。！？、,.!?！～~]/g, ''))
    if (state.phase === 'explain' && (acknowledgementOnly || answerOnly)) {
      const last = state.evaluations?.at(-1)
      const gap = last?.verdict === 'incomplete' && last.teachBackStartIndex === state.teachBackStartIndex ? last.gap : ''
      await this.saveCoaching(row, { ...state, version: state.version + 1, messages: [...messages, { role: 'assistant', content: gap || '试着当一次小老师：先用自己的话讲一个关键步骤，以及为什么这样做。不用背术语，我们可以一句句补充。' }] })
      return this.coaching(userId, id)
    }
    const lastRetry = await this.prisma.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId: id, status: 'retry_required' }, orderBy: { attempt: 'desc' } })
    const start = Number.isSafeInteger(state.teachBackStartIndex) && state.teachBackStartIndex! >= 0 && state.teachBackStartIndex! < messages.length ? state.teachBackStartIndex! : messages.length - 1
    const teachBackResponses = state.phase === 'explain' ? messages.slice(start).filter(item => item.role === 'user').map(item => item.content) : []
    let response: Awaited<ReturnType<StudentWrongQuestionAiAnalysisService['guideWrongQuestion']>>
    try {
      response = await this.coach.guideWrongQuestion({ question: { grade: row.user?.studentProfile?.grade?.name || null, title: row.question.title, options: row.question.options.map(({ label, content }) => ({ label, content })), originalAnswer: row.userAnswer, correctAnswer: row.correctAnswer, analysis: row.question.analysis, hints: (row.uploadCoachCard as any)?.stepHints, diagramDescription: (row.uploadCoachCard as any)?.diagramDescription, latestPracticeFeedback: lastRetry?.submittedAnswers || null }, phase: state.phase, messages, teachBackResponses, requestId: body.requestId })
    } catch (error) {
      this.logger.warn(JSON.stringify({ event: 'wrong_question_coaching_evaluation_failed', wrongQuestionId: id, requestId: body.requestId, version: state.version, phase: state.phase, protocolVersion: TEACH_BACK_PROTOCOL_VERSION }))
      throw error
    }
    let assessment: WrongQuestionTeachBack | undefined
    if (state.phase === 'explain') {
      const checked = readTeachBack(response.teachBack, teachBackResponses)
      if (!checked.ok) throw new ServiceUnavailableException({ code: 'wrong_question_ai_unavailable', message: '这次暂时没能完成判断，你的输入仍保留在输入框中，请重试。' })
      assessment = checked.assessment
    }
    // The validated assessment owns both the student feedback and phase decision.
    const next = assessment ? assessment.verdict === 'ready' ? 'practice' : assessment.verdict === 'incorrect' ? 'guide' : 'explain'
      : response.nextStep === 'practice' ? 'explain' : response.nextStep
    const reply = assessment ? assessment.verdict === 'ready' ? '你已讲清本题的关键步骤、理由，以及原来的卡点或检查方法。本次复述通过，现在进入变式练习。' : assessment.gap
      : response.nextStep === 'practice' ? '接下来请把我当成第一次学这道题的同学，用自己的话讲讲关键步骤、理由，以及原来哪里错了或下次怎样检查。可以分几次说。' : response.reply
    const evidence: CoachingEvaluation['evidence'] = {}
    if (assessment) for (const key of TEACH_BACK_QUOTE_KEYS) {
      const quote = assessment[key]
      if (!quote) continue
      const messageIndex = messages.findIndex((message, index) => index >= start && message.role === 'user' && message.content.includes(quote))
      const offset = messages[messageIndex].content.indexOf(quote)
      evidence[key] = { messageIndex, start: offset, end: offset + quote.length }
    }
    const evaluation: CoachingEvaluation = { version: state.version + 1, requestId: body.requestId, recordedAt: new Date().toISOString(), protocolVersion: TEACH_BACK_PROTOCOL_VERSION, phaseBefore: state.phase, phaseAfter: next, ...(assessment ? { teachBackStartIndex: start } : {}), verdict: assessment?.verdict || 'guided', gap: assessment?.gap || '', evidence }
    await this.saveCoaching(row, { ...state, version: state.version + 1, phase: next, ...(next === 'explain' ? { teachBackStartIndex: state.phase === 'explain' ? start : messages.length } : { teachBackStartIndex: undefined }), evaluations: [...(state.evaluations || []), evaluation], messages: [...messages, { role: 'assistant', content: reply }] })
    return this.coaching(userId, id)
  }

  async advanceCoaching(userId: number, id: number, body: any) {
    await this.requireLegacyTarget(userId, id)
    if (!body || !Number.isSafeInteger(body.version) || body.version < 0 || typeof body.requestId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(body.requestId)
      || (body.message !== undefined && (typeof body.message !== 'string' || body.message.length > 4000))) throw new BadRequestException('下一步请求格式不正确，请刷新后重试')
    if (!['guide', 'explain'].includes(body.fromPhase)) throw new BadRequestException('只支持从引导或复述进入下一步，练习需要完成后提交')
    const row = await this.ownedQuestion(userId, id)
    const state = readCoaching(row.coachingState)
    const message = body.message?.trim() || ''
    const previous = state.evaluations?.find(item => item.requestId === body.requestId)
    const savedMessage = state.messages.find(item => item.requestId === body.requestId)
    if (previous) {
      if (previous.verdict !== 'manual' || previous.phaseBefore !== body.fromPhase || previous.version !== body.version + 1 || (savedMessage?.content || '') !== message) throw new ConflictException('本次请求内容已变化，请重新操作')
      return this.coaching(userId, id)
    }
    if (savedMessage) throw new ConflictException('本次请求已用于对话，请重新操作')
    if (state.version !== body.version || state.phase !== body.fromPhase) throw new ConflictException('学习进度已更新，请同步后继续')
    const next = state.phase === 'guide' ? 'explain' : 'practice'
    const messages: CoachingState['messages'] = [...state.messages, ...(message ? [{ role: 'user' as const, content: message, requestId: body.requestId }] : [])]
    const entry = next === 'explain'
      ? '你选择自主进入费曼复述。可以用自己的话讲讲做法、理由，以及原来哪里错了或下次怎样检查；也可以自行进入变式练习。'
      : '你选择自主进入变式练习。先独立做题检验理解，遇到卡点可以返回引导。本次切换不作为复述通过的判定。'
    const evaluation: CoachingEvaluation = { version: state.version + 1, requestId: body.requestId, recordedAt: new Date().toISOString(), protocolVersion: 'wrong-question-manual-next.v1', phaseBefore: state.phase, phaseAfter: next, verdict: 'manual', gap: '', evidence: {} }
    await this.saveCoaching(row, { ...state, version: state.version + 1, phase: next, teachBackStartIndex: next === 'explain' ? messages.length : undefined,
      messages: [...messages, { role: 'assistant', content: entry }], evaluations: [...(state.evaluations || []), evaluation] })
    return this.coaching(userId, id)
  }

  private async saveCoaching(row: { id: number; userId: number; coachingState: any }, state: CoachingState) {
    if (row.coachingState?.dialoguePending && state.dialoguePending && state.version !== row.coachingState.version) throw new ConflictException('请先处理已保存的练习回答')
    const updated = await saveUploadedCoaching(this.prisma, { id: row.id, userId: row.userId }, { expected: row.coachingState, next: state as any })
    if (updated.count !== 1) throw new ConflictException('学习进度已更新，请刷新后继续')
    // Pending-dialogue continuation must reuse the exact JSON committed by CAS.
    Object.assign(state, updated.coachingState)
  }

  async prepareCoachingPractice(userId: number, id: number) {
    await this.requireLegacyTarget(userId, id)
    const row = await this.ownedQuestion(userId, id)
    if (readCoaching(row.coachingState).phase !== 'practice') throw new BadRequestException('先完成引导和思路讲解，再开始练习')
    const existing = await this.prisma.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId: id }, orderBy: { attempt: 'desc' } })
    if (existing?.status === 'active' || existing?.status === 'mastered') return this.coaching(userId, id)
    const card = { title: row.question.title, type: row.question.type, options: row.question.options.map(({ label, content }) => ({ label, content })), difficulty: row.difficulty || 2, correctAnswer: row.correctAnswer, analysis: row.question.analysis || '', subject: row.question.subject?.name || null, knowledgePoints: row.question.knowledgePoints.map(link => link.knowledgePoint.name), userAnswer: row.userAnswer, errorReason: row.errorReason || '', remediation: '根据辅导中的关键步骤练习。', stepHints: [], pitfalls: [], variants: [] } as UploadedWrongQuestionCard
    const savedCard = row.uploadCoachCard as Partial<UploadedWrongQuestionCard> | null
    if (!card.knowledgePoints.length && Array.isArray(savedCard?.knowledgePoints)) card.knowledgePoints = savedCard.knowledgePoints.filter(item => typeof item === 'string')
    if (Array.isArray(savedCard?.stepHints)) card.stepHints = savedCard.stepHints.filter(item => typeof item === 'string')
    if (Array.isArray(savedCard?.pitfalls)) card.pitfalls = savedCard.pitfalls.filter(item => typeof item === 'string')
    if (typeof savedCard?.remediation === 'string') card.remediation = savedCard.remediation
    if (typeof savedCard?.diagramDescription === 'string') card.diagramDescription = savedCard.diagramDescription
    if (savedCard?.diagram) card.diagram = savedCard.diagram
    card.variants = await this.coach.generateUploadedVariants(card, [])
    try {
      await this.prisma.$transaction(async tx => {
        const bank = await publicBank(tx, userId, row.question.subjectId || undefined)
        const variants = await Promise.all(card.variants.map(item => createQuestion(tx, bank.id, userId, item, { sourceLabel: '错题辅导 · 变式训练', sourceRef: `wrong-question:${id}`, subjectId: row.question.subjectId, knowledgePointId: row.question.knowledgePointId, chapterId: row.question.chapterId, knowledgePointLabels: card.knowledgePoints })))
        await tx.studentUploadedWrongQuestionTrainingSet.create({ data: { wrongQuestionId: id, userId, attempt: (existing?.attempt || 0) + 1, questionIds: variants.map(item => item.id), status: 'active' } })
        await saveUploadedCoachCard(tx, { id, userId }, card as any)
        await tx.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: { increment: 5 } } })
      })
    } catch (error: any) { if (error?.code !== 'P2002') throw error }
    return this.coaching(userId, id)
  }

  async submitCoachingPractice(userId: number, id: number, body: unknown) {
    await this.requireLegacyTarget(userId, id)
    const row = await this.ownedQuestion(userId, id)
    const state = readCoaching(row.coachingState)
    if (state.phase !== 'practice') throw new BadRequestException('先完成引导和思路讲解，再开始练习')
    const snapshot = await this.coaching(userId, id)
    if (snapshot.phase === 'review') return snapshot
    await this.submitTraining(userId, id, body)
    return this.coaching(userId, id)
  }

  async reflectCoaching(userId: number, id: number, body: any) { return this.common.reflectCoaching(userId, { kind: 'wrong-question', id }, body) }

  private readonly legacyTrainingInFlight = new Set<string>()

  async submitTraining(userId: number, wrongQuestionId: number, body: unknown) {
    await this.requireLegacyTarget(userId, wrongQuestionId)
    const answers = trainingAnswers(body)
    const wrongWhere = { id: wrongQuestionId, userId }
    const gradingKey = `${userId}:${wrongQuestionId}`
    if (this.legacyTrainingInFlight.has(gradingKey)) throw new ConflictException('本轮正在判分，请稍后重试')
    this.legacyTrainingInFlight.add(gradingKey)
    try {
      const { wrong, set, ids, questionQuery, questions } = await this.prisma.$transaction(async tx => {
        const wrong = await tx.wrongQuestion.findFirst({ where: wrongWhere, select: { coachingState: true } })
        if (!wrong) throw new NotFoundException('错题不存在')
        if (wrong.coachingState && readCoaching(wrong.coachingState).phase !== 'practice') throw new BadRequestException('先完成引导和思路讲解，再开始练习')
        const set = await tx.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId, status: 'active' }, orderBy: { attempt: 'desc' } })
        if (!set) throw new NotFoundException('当前没有待完成的变式训练')
        const ids = questionIds(set.questionIds)
        if (answers.length !== 5 || new Set(answers.map(item => item.questionId)).size !== 5 || answers.some(item => !ids.includes(item.questionId))) throw new BadRequestException('请完成当前全部五道训练题')
        const questionQuery = {
          where: { id: { in: ids } }, orderBy: { id: 'asc' as const },
          select: { id: true, title: true, type: true, content: true, options: { select: { label: true, content: true }, orderBy: [{ sortOrder: 'asc' as const }, { id: 'asc' as const }] }, correctAnswer: true, analysis: true },
        }
        const questions = await tx.question.findMany(questionQuery)
        if (questions.length !== 5) throw new BadRequestException('训练题数据不完整，请重新生成')
        return { wrong, set, ids, questionQuery, questions }
      })
      const deadline = AbortSignal.timeout(18_000)
      const results: Array<{ questionId: number; title: string; options: Array<{ label: string; content: string }>; answer: string; correct: boolean; correctAnswer: string; analysis: string }> = []
      for (const id of ids) {
        const question = questions.find(item => item.id === id)!
        const answer = answers.find(item => item.questionId === id)!.answer
        const { title, type, options, correctAnswer, analysis } = question
        const diagram = (question.content as { diagram?: unknown } | null)?.diagram
        const needsReason = type === 'short_answer' && !options.length && !diagram && !/如图|图中|下图|见图/u.test(title)
          && legacyTrainingReasonRequired(title)
        // Keep the model outside the transaction. An uncertain result leaves the whole round active.
        const correct = needsReason ? (await this.coach.assessVariant({ title, type, options, correctAnswer, analysis }, answer, deadline)).correct
          : normalizeAnswer(answer) === normalizeAnswer(correctAnswer)
        results.push({ questionId: id, title: title || '', options: options || [], answer, correct, correctAnswer, analysis: analysis || '' })
      }
      const mastered = results.every(item => item.correct)
      const outcome = await this.prisma.$transaction(async tx => {
        const [latest] = await tx.$queryRaw<Array<{ coachingState: Prisma.JsonValue }>>`
          SELECT coaching_state AS "coachingState" FROM wrong_questions
          WHERE id = ${wrongQuestionId} AND user_id = ${userId} FOR UPDATE
        `
        if (!latest || !isDeepStrictEqual(latest.coachingState, wrong.coachingState)) {
          throw new ConflictException('学习进度已更新，请同步后重试')
        }
        const claimed = await tx.studentUploadedWrongQuestionTrainingSet.updateMany({
          where: { id: set.id, userId, wrongQuestionId, status: 'active', questionIds: { equals: ids } }, data: { status: 'grading' },
        })
        if (claimed.count !== 1) throw new ConflictException('本轮结果已更新，请同步学习进度')
        if (!isDeepStrictEqual(await tx.question.findMany(questionQuery), questions)) throw new ConflictException('题目已更新，请同步后重试')
        await tx.studentUploadedWrongQuestionTrainingSet.update({ where: { id: set.id }, data: { status: mastered ? 'mastered' : 'retry_required', submittedAnswers: results } })
        if (wrong.coachingState) {
          const state = readCoaching(wrong.coachingState)
          const feedback = mastered ? '本轮5题全部答对。请写下一句话：这次错在哪里，下次准备怎样检查？本轮通过不代表长期掌握，之后还要复习。' : `本轮5题已完成，有 ${results.filter(item => !item.correct).length} 题需要继续巩固。请先查看答案与解析，写下这次的卡点和下次检查方法；这道错题会保持待巩固状态。`
          const updated = await recordUploadedPracticeResult(tx, { id: wrongQuestionId, userId }, { correct: mastered, fiveQuestionTraining: true, coaching: { expected: wrong.coachingState, next: { ...state, version: state.version + 1, phase: 'review', messages: [...state.messages, { role: 'assistant', content: feedback }] } as any } })
          if (updated.count !== 1) throw new ConflictException('学习进度已更新，请同步后重试')
        } else await recordUploadedPracticeResult(tx, { id: wrongQuestionId, userId }, { correct: mastered, fiveQuestionTraining: true })
        return { mastered, results, attempt: set.attempt, setId: set.id }
      })
      return { ...outcome, retryRequired: !outcome.mastered }
    } finally {
      this.legacyTrainingInFlight.delete(gradingKey)
    }
  }

  private async questions(value: unknown) {
    const ids = questionIds(value)
    const found = await (this.prisma as any).question.findMany({ where: { id: { in: ids } }, include: { options: { orderBy: { sortOrder: 'asc' } } } })
    if (found.length !== ids.length) throw new BadRequestException('训练题数据不完整，请重新生成')
    return ids.map(id => {
      const item = found.find((question: any) => question.id === id)!
      return { id: item.id, title: item.title, type: item.type, ...((item.content as any)?.diagram ? { diagram: (item.content as any).diagram } : {}), options: item.options.map((option: any) => ({ label: option.label, content: option.content })) }
    })
  }
}

async function publicBank(tx: any, userId: number, subjectId?: number) {
  const existing = await tx.questionBank.findFirst({ where: { name: '学生上传公共题库', subjectId: subjectId || null }, select: { id: true } })
  return existing || tx.questionBank.create({ data: { name: '学生上传公共题库', description: '仅展示“学生上传”的已确认题目；上传者身份和作答记录不公开。', subjectId: subjectId || null, status: 1, createdById: userId }, select: { id: true } })
}
/** Photo confirmation authorizes only a private mistake; shared content still requires review. */
export async function createPhotoUploadedContent(tx: any, userId: number, card: UploadedWrongQuestionCard, sourceRef: string) {
  const subject = await resolvePhotoSubject(tx, card.subject)
  const bank = await publicBank(tx, userId, subject?.id)
  const question = await createQuestion(tx, bank.id, userId, { title: card.title, type: card.type, difficulty: card.difficulty || 2, options: card.options, correctAnswer: '', analysis: '' }, { sourceLabel: '学生上传', sourceRef, subjectId: subject?.id, pendingReview: true })
  return question
}
async function createQuestion(tx: any, bankId: number, userId: number, item: Pick<UploadedWrongQuestionCard, 'title' | 'type' | 'difficulty' | 'correctAnswer' | 'analysis' | 'options'> | UploadedWrongQuestionVariant, meta: { sourceLabel: string; sourceRef: string; subjectId?: number | null; knowledgePointId?: number | null; chapterId?: number | null; knowledgePointLabels?: string[]; pendingReview?: boolean }) {
  const optionRows = item.options.map((option, sortOrder) => ({ label: option.label, content: option.content, isCorrect: item.correctAnswer.split(/[,，、\s]+/).includes(option.label) || option.content === item.correctAnswer ? 1 : 0, sortOrder }))
  return tx.question.create({ data: {
    questionBankId: bankId, type: item.type, title: item.title, correctAnswer: item.correctAnswer, analysis: item.analysis || null, difficulty: item.difficulty, status: meta.pendingReview ? 0 : 1,
    origin: 'student_uploaded', sourceRef: meta.sourceRef, sourceLabel: meta.sourceLabel, reviewStatus: meta.pendingReview ? 'pending_review' : 'approved', reviewVersion: 1, authoringState: meta.pendingReview ? 'draft' : 'published_ready', createdById: userId,
    subjectId: meta.subjectId || null, knowledgePointId: meta.knowledgePointId || null, chapterId: meta.chapterId || null,
    content: { schemaVersion: 'student-uploaded-question.v1', publicAttribution: '学生上传', knowledgePoints: meta.knowledgePointLabels || [], ...(('diagram' in item && item.diagram) ? { diagram: item.diagram } : {}) }, contentHash: questionHash(item),
    ...(meta.knowledgePointId ? { knowledgePoints: { create: [{ knowledgePointId: meta.knowledgePointId }] } } : {}), options: { create: optionRows },
  } })
}
function confirmation(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('错题确认信息不正确')
  const body = value as Record<string, unknown>
  if (!Number.isSafeInteger(body.draftId) || Number(body.draftId) < 1) throw new BadRequestException('错题识别卡已失效，请重新上传')
  const text = (key: string, max: number, allowEmpty = false) => {
    if (body[key] === undefined) return undefined
    if (typeof body[key] !== 'string' || (body[key] as string).length > max || (!allowEmpty && !(body[key] as string).trim())) throw new BadRequestException('请填写完整的题目和当时作答信息')
    return (body[key] as string).trim()
  }
  return { draftId: Number(body.draftId), title: text('title', 20_000), userAnswer: text('userAnswer', 20_000), diagramDescription: text('diagramDescription', 2000, true), options: body.options === undefined ? undefined : confirmedOptions(body.options) }
}
function confirmedOptions(value: unknown): Array<{ label: string; content: string }> {
  if (!Array.isArray(value) || value.length > 8) throw new BadRequestException('选项数量不能超过8个')
  const options = value.map(option => {
    if (!option || typeof option.label !== 'string' || !/^[A-H]$/.test(option.label) || typeof option.content !== 'string' || !option.content.trim() || option.content.length > 20_000) throw new BadRequestException('请补全每个选项的标签和内容')
    return { label: option.label, content: option.content.trim() }
  })
  if (new Set(options.map(option => option.label)).size !== options.length) throw new BadRequestException('选项标签不能重复')
  return options
}
function validateConfirmedQuestion(card: UploadedWrongQuestionCard) {
  if (!card.title?.trim()) throw new BadRequestException('请填写题目')
  card.options = confirmedOptions(card.options)
  if (['choice', 'single_choice', 'multiple_choice'].includes(card.type)) {
    if (card.options.length < 2) throw new BadRequestException('请补齐至少两个选项后保存')
    if (card.userAnswer !== '未填写') {
      const labels = card.userAnswer.toUpperCase().split(/[,，、\s]+/).filter(Boolean)
      if (!labels.length || new Set(labels).size !== labels.length || (card.type !== 'multiple_choice' && labels.length !== 1) || labels.some(label => !card.options.some(option => option.label === label))) throw new BadRequestException('请重新选择我当时的答案，或选择当时没作答')
      card.userAnswer = labels.join(',')
    }
  }
}

function trainingAnswers(value: unknown) { if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray((value as any).answers)) throw new BadRequestException('请提交五道训练题的答案'); return (value as any).answers.map((item: any) => { if (!Number.isSafeInteger(item?.questionId) || item.questionId < 1 || typeof item.answer !== 'string' || !item.answer.trim() || item.answer.length > 20_000) throw new BadRequestException('训练答案格式不正确'); return { questionId: item.questionId, answer: item.answer.trim() } }) }
function questionIds(value: unknown): number[] { if (!Array.isArray(value) || ![1, 5].includes(value.length) || value.some(id => !Number.isSafeInteger(id) || id < 1)) throw new BadRequestException('训练题数据不完整，请重新生成'); return value }
function isCard(value: unknown): value is UploadedWrongQuestionCard { return !!value && typeof value === 'object' && 'variants' in value }
function validCard(value: unknown): UploadedWrongQuestionCard { if (!isCard(value) || !Array.isArray(value.variants) || ![0, 5].includes(value.variants.length) || !value.title || (value.variants.length > 0 && !hasRequiredVariantMix(value.variants))) throw new BadRequestException('错题识别卡内容不完整，请重新上传'); return structuredClone(value) }
function hasRequiredVariantMix(variants: UploadedWrongQuestionVariant[]) { const counts = variants.reduce((result, item) => ({ ...result, [item.level || 'missing']: (result[item.level || 'missing'] || 0) + 1 }), {} as Record<string, number>); return counts.basic === 2 && counts.intermediate === 2 && counts.advanced === 1 && Object.keys(counts).length === 3 }
function questionHash(item: Pick<UploadedWrongQuestionCard, 'title' | 'type' | 'difficulty' | 'correctAnswer' | 'options'> | UploadedWrongQuestionVariant) { return createHash('sha256').update(JSON.stringify({ title: item.title, type: item.type, difficulty: item.difficulty, correctAnswer: item.correctAnswer, options: item.options })).digest('hex') }

function learningCommand(body: any) { if (!body || !Number.isSafeInteger(body.version) || body.version < 0 || typeof body.requestId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(body.requestId)) throw new BadRequestException('学习请求格式不正确') }

function legacyTrainingReasonRequired(title: string) {
  if (/若有需要|如有必要|可酌情/u.test(title)) return false
  return title.split(/[，,。！？；;\n]/u).some(clause =>
    !/不要求|无需|无须|不用|不必|可选|可自行|任选/u.test(clause)
    && /(?:^|并)\s*(?:(?:请|须|必须|要求)\s*)?(?:说明|解释|简述|写出|给出).{0,16}(?:理由|依据|原因|推导过程)/u.test(clause))
}
