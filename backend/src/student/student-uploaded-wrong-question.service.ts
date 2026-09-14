import { recordAiCall, type CallObservation } from '../ai-models/ai-call-metrics'
import { clientLatency } from './wrong-question-latency'
import { WrongQuestionConversationSession, type ConversationStream, type WrongQuestionConversation } from './wrong-question-conversation'
import { createUploadedWrongQuestion, saveUploadedCoaching, recordUploadedPracticeResult, saveUploadedCoachCard } from '../learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { dialogueProgress, publicDialoguePractice, startsGuidedRound, type DialoguePractice } from './wrong-question-dialogue-practice'
import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { sourceImageData } from './wrong-question-source-image'
import type { RecognitionPreview } from './wrong-question-recognition-preview'
import { StudentWrongQuestionAiAnalysisService, learningDisplayText, type UploadedWrongQuestionCard, type UploadedWrongQuestionGeometryDiagram, type UploadedWrongQuestionVariant } from './student-wrong-question-ai-analysis.service'
import { readTeachBack, TEACH_BACK_PROTOCOL_VERSION, TEACH_BACK_QUOTE_KEYS, type WrongQuestionTeachBack } from './wrong-question-teachback-assessment'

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
type CoachingEvaluation = {
  version: number; requestId: string; recordedAt: string; protocolVersion: string
  phaseBefore: CoachingState['phase']; phaseAfter: CoachingState['phase']; teachBackStartIndex?: number
  verdict: WrongQuestionTeachBack['verdict'] | 'guided' | 'manual'; gap: string
  evidence: Partial<Record<typeof TEACH_BACK_QUOTE_KEYS[number], { messageIndex: number; start: number; end: number }>>
}
type CoachingModelMessage = { role: 'user' | 'assistant'; content: string }
type CoachingState = { imageUploads?: Array<{ requestId: string; imageId: number; sha256: string }>; conversation?: WrongQuestionConversation; viewPhase?: 'guide' | 'explain' | 'practice' | 'review'; dialoguePractice?: DialoguePractice; dialoguePending?: { questionId?: string; requestId: string; fingerprint: string; message: string; action: string }; learningMap?: { content: string; recordedAt: string; diagram?: UploadedWrongQuestionGeometryDiagram }; learningRequests?: Array<{ requestId: string; fingerprint: string }>; modelMessages?: CoachingModelMessage[]; version: number; phase: 'guide' | 'explain' | 'practice' | 'review'; messages: Array<{ role: 'user' | 'assistant'; content: string; imageId?: number; roundId?: string; requestId?: string }>; reflection?: string; teachBackStartIndex?: number; evaluations?: CoachingEvaluation[] }
const newCoaching = (modelMessages: CoachingModelMessage[] = []): CoachingState => ({ version: 0, phase: 'guide', modelMessages, messages: [{ role: 'assistant', content: '这道题的讲解与对话会保存在这里。哪里不懂可以随时问，也可以直接进入变式练习。' }] })

/** Existing upload/coaching entry; natural conversations share the correction lifecycle. */
@Injectable()
export class StudentUploadedWrongQuestionService {
  private readonly logger = new Logger(StudentUploadedWrongQuestionService.name)
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly coach: StudentWrongQuestionAiAnalysisService,
  ) { this.conversations = new WrongQuestionConversationSession(prisma, coach) }
  private readonly conversations: WrongQuestionConversationSession

  private collectionTimer?: ReturnType<typeof setInterval>
  private collecting = false
  onModuleInit() { this.collectionTimer = setInterval(() => { void this.collectConversations() }, 30_000); this.collectionTimer.unref() }
  onModuleDestroy() { if (this.collectionTimer) clearInterval(this.collectionTimer) }
  async collectConversations() {
    if (this.collecting) return
    this.collecting = true
    try { await this.conversations.collectDue() }
    catch { this.logger.warn('错题后台整理暂未完成，持久任务将重试') }
    finally { this.collecting = false }
  }

  /** Save private source evidence before any model call. Same upload request replays one record. */
  async startImageConversation(userId: number, image: UploadedImage, body: any) {
    if (typeof body?.requestId !== 'string' || !/^[-a-zA-Z0-9]{8,80}$/.test(body.requestId) || typeof body.userAnswer !== 'string' || body.userAnswer.length > 4000) throw new BadRequestException('上传请求格式不正确')
    const source = sourceImageData(image.mimetype, await readFile(image.path))
    const ref = `conversation-upload:${body.requestId}`
    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userId}:${ref}`}))`
      const existing = await tx.wrongQuestion.findFirst({ where: { userId, sourceContextRef: ref }, include: { sourceImage: true } })
      if (existing) {
        if (existing.sourceImage?.sha256 !== source.sha256 || existing.userAnswer !== body.userAnswer) throw new ConflictException('上传请求内容已变化')
        return { wrongQuestionId: existing.id, startCoaching: true }
      }
      const bank = await publicBank(tx, userId)
      const question = await tx.question.create({ data: { questionBankId: bank.id, createdById: userId, title: '上传的原题（请查看图片）', type: 'short_answer', content: {}, correctAnswer: '', status: 0, reviewStatus: 'pending_review', sourceLabel: '学生上传', sourceRef: ref } })
      const wrong = await createUploadedWrongQuestion(tx, { userId, questionId: question.id, sourceContextRef: ref, userAnswer: body.userAnswer, correctAnswer: '', errorReason: '待核对', remediation: '', analysis: '', difficulty: 1, sourceVersion: source.sha256, card: {}, coaching: newCoaching() })
      await tx.studentWrongQuestionSourceImage.create({ data: { ...source, wrongQuestionId: wrong.id } })
      return { wrongQuestionId: wrong.id, startCoaching: true }
    })
  }

  async saveConversationImage(userId: number, id: number, image: UploadedImage, body: any) {
    if (typeof body?.requestId !== 'string' || !/^[-a-zA-Z0-9]{8,80}$/.test(body.requestId)) throw new BadRequestException('图片请求格式不正确')
    const source = sourceImageData(image.mimetype, await readFile(image.path))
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
    const source = sourceImageData(image.mimetype, await readFile(image.path))
    const recognized = await this.coach.recognizeUploadedQuestionImage({ mimeType: source.mimeType, data: source.data })
    return this.createRecognizedDraft(userId, recognized, source)
  }

  /** Buffers model output in the coach and writes the private draft only after it validates. */
  async *recognizeStream(userId: number, image: UploadedImage, signal?: AbortSignal): AsyncIterable<UploadedWrongQuestionUploadStreamEvent> {
    const uploaded = sourceImageData(image.mimetype, await readFile(image.path))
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
      const subject = card.subject ? await tx.subject.findFirst({ where: { name: card.subject }, select: { id: true } }) : null
      const pointCandidates = card.knowledgePoints.length
        ? await tx.knowledgePoint.findMany({ where: { name: { in: card.knowledgePoints }, ...(subject ? { chapter: { subjectId: subject.id } } : {}) }, select: { id: true, name: true, chapterId: true } })
        : []
      // Prefer the most specific AI label that maps to exactly one textbook point.
      const point = [...card.knowledgePoints]
        .sort((left, right) => right.length - left.length)
        .map(name => pointCandidates.filter((candidate: any) => candidate.name === name))
        .find((candidates: any[]) => candidates.length === 1)?.[0] || null
      const bank = await publicBank(tx, userId, subject?.id)
      const knowledgePointLabels = card.knowledgePoints
      const original = await createQuestion(tx, bank.id, userId, card, { sourceLabel: '学生上传', sourceRef: 'student-uploaded:pending', subjectId: subject?.id, knowledgePointId: point?.id, chapterId: point?.chapterId, knowledgePointLabels })
      const wrong = await createUploadedWrongQuestion(tx, {
        userId, questionId: original.id, userAnswer: card.userAnswer, correctAnswer: card.correctAnswer,
        errorReason: card.errorReason, remediation: card.remediation, analysis: card.analysis, difficulty: card.difficulty,
        sourceVersion: questionHash(card), card, coaching: newCoaching([uploadedQuestionContext(card)]),
      })
      const moved = await tx.studentWrongQuestionSourceImage.updateMany({ where: { draftId: draft.id }, data: { draftId: null, wrongQuestionId: wrong.id, expiresAt: null } })
      if (draft.sourceImage && moved.count !== 1) throw new ConflictException('原图保存未完成，请重试确认')
      await tx.question.update({ where: { id: original.id }, data: { sourceRef: `student-uploaded:${wrong.id}` } })
      const variants = await Promise.all(card.variants.map(item => createQuestion(tx, bank.id, userId, item, { sourceLabel: '学生上传 · 变式训练', sourceRef: `wrong-question:${wrong.id}`, subjectId: subject?.id, knowledgePointId: point?.id, chapterId: point?.chapterId, knowledgePointLabels })))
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

  async coaching(userId: number, id: number) {
    const row = await this.ownedQuestion(userId, id)
    const state = readCoaching(row.coachingState)
    const lastSet = !state.conversation && (state.phase === 'practice' || state.phase === 'review') ? await this.prisma.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId: id }, orderBy: { attempt: 'desc' } }) : null
    if (lastSet?.status === 'mastered') state.phase = 'review'
    const card = row.uploadCoachCard as any
    const points = row.question.knowledgePoints.map(link => link.knowledgePoint.name)
    const source = await (this.prisma as any).studentWrongQuestionSourceImage.findFirst({ where: { wrongQuestionId: id }, select: { id: true } })
    const { reportProgress: _progress, imageUploads: _images, conversation: _conversation, evaluations: _evaluations, learningRequests: _requests, modelMessages: _modelMessages, dialoguePractice: _dialoguePractice, dialoguePending: _dialoguePending, ...publicState } = state as CoachingState & { reportProgress?: unknown }
    // Attach existing text-only rounds to their original assistant message without rewriting stored history.
    publicState.messages = publicState.messages.map(message => {
      if (message.role !== 'assistant' || message.roundId) return message
      const round = state.dialoguePractice?.rounds.find(item => message.content.includes(item.question.prompt))
      return round ? { ...message, roundId: round.id } : message
    })
    const last = state.evaluations?.at(-1)
    if (isLegacyHintMap(row, state)) delete publicState.learningMap
    return { wrongQuestionId: id, ...publicState, conversation: await this.conversations.read(userId, id), dialoguePractice: publicDialoguePractice(state.dialoguePractice), dialoguePending: state.dialoguePending ? { questionId: state.dialoguePending.questionId, requestId: state.dialoguePending.requestId, message: state.dialoguePending.message, action: state.dialoguePending.action } : undefined, manualAdvance: last?.verdict === 'manual' && last.phaseAfter === state.phase, question: { hasSourceImage: !!source, ...(card?.diagram ? { diagram: card.diagram } : {}), title: row.question.title, type: row.question.type, subject: row.question.subject?.name || null, difficulty: row.difficulty, options: row.question.options.map(option => ({ label: option.label, content: option.content })), userAnswer: row.userAnswer, knowledgePoints: points.length ? points : Array.isArray(card?.knowledgePoints) ? card.knowledgePoints : [] },
      training: state.phase === 'practice' && lastSet?.status === 'active' ? await this.training(userId, id) : null,
      results: state.phase === 'review' || lastSet?.status === 'retry_required' ? (Array.isArray(lastSet?.submittedAnswers) ? (lastSet!.submittedAnswers as any[]).map(({ requestId: _requestId, version: _version, ...result }) => result) : null) : null }
  }

  private learningReference(row: any) {
    return { title: row.question.title, type: row.question.type, options: row.question.options.map(({ label, content }: any) => ({ label, content })), originalAnswer: row.userAnswer, correctAnswer: row.correctAnswer, analysis: row.question.analysis, subject: row.question.subject?.name, grade: row.user?.studentProfile?.grade?.name || null, difficulty: row.difficulty, knowledgePoints: row.question.knowledgePoints.map((item: any) => item.knowledgePoint.name), savedCard: row.uploadCoachCard ? { stepHints: row.uploadCoachCard.stepHints, pitfalls: row.uploadCoachCard.pitfalls, knowledgePoints: row.uploadCoachCard.knowledgePoints, diagramDescription: row.uploadCoachCard.diagramDescription, diagram: row.uploadCoachCard.diagram } : null }
  }

  async prepareLearningMap(userId: number, id: number) {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    if (state.learningMap && !isLegacyHintMap(row, state)) return this.coaching(userId, id)
    const reference = this.learningReference(row)
    const content = await this.coach.learningMap(reference)
    const diagram = await this.optionalLearningMapDiagram(row.id, reference)
    await this.saveCoaching(row, { ...state, version: state.version + 1, modelMessages: appendModelMessages(state, row, content), learningMap: { content, recordedAt: new Date().toISOString(), ...(diagram ? { diagram } : {}) } })
    return this.coaching(userId, id)
  }

  /** Streams uncommitted display text, then saves and publishes the verified map once. */
  async *prepareLearningMapStream(userId: number, id: number): AsyncIterable<UploadedWrongQuestionLearningMapStreamEvent> {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    if (state.learningMap && !isLegacyHintMap(row, state)) {
      yield { type: 'completed', result: await this.coaching(userId, id) }
      return
    }
    const answerPreview = learningDisplayText(String(row.correctAnswer || '').trim())
    if (answerPreview) yield { type: 'answer_preview', content: answerPreview }
    const reference = this.learningReference(row)
    for await (const event of this.coach.learningMapStream(reference)) {
      if (event.type === 'first_content') {
        yield event
        continue
      }
      if (event.type === 'delta') {
        yield event
        continue
      }
      const diagram = await this.optionalLearningMapDiagram(row.id, reference)
      await this.saveCoaching(row, { ...state, version: state.version + 1, modelMessages: appendModelMessages(state, row, event.content), learningMap: { content: event.content, recordedAt: new Date().toISOString(), ...(diagram ? { diagram } : {}) } })
      yield { type: 'completed', result: await this.coaching(userId, id) }
    }
  }

  /** Adds an illustration to an existing text-only map without regenerating its explanation. */
  async prepareLearningMapDiagram(userId: number, id: number) {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    if (!state.learningMap || isLegacyHintMap(row, state)) throw new BadRequestException('请先查看完整解题，再绘制讲解图')
    if (state.learningMap.diagram) return this.coaching(userId, id)
    const diagram = await this.coach.learningMapDiagram(this.learningReference(row))
    if (!diagram) throw new BadRequestException('这道题没有需要绘制的几何示意图')
    await this.saveCoaching(row, { ...state, version: state.version + 1, learningMap: { ...state.learningMap, diagram } })
    return this.coaching(userId, id)
  }

  private async optionalLearningMapDiagram(wrongQuestionId: number, reference: ReturnType<StudentUploadedWrongQuestionService['learningReference']>) {
    if (typeof (this.coach as any).learningMapDiagram !== 'function') return undefined
    try { return await this.coach.learningMapDiagram(reference) }
    catch {
      this.logger.warn(JSON.stringify({ event: 'wrong_question_learning_map_diagram_unavailable', wrongQuestionId }))
      return undefined
    }
  }

  async learningHistory(userId: number, id: number) {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    const conversation = state.conversation ? await this.conversations.read(userId, id) : null
    const sets = await this.prisma.studentUploadedWrongQuestionTrainingSet.findMany({ where: { userId, wrongQuestionId: id }, orderBy: { attempt: 'asc' } })
    return { wrongQuestionId: id, learningMap: state.learningMap || null, messages: row.coachingState ? state.messages.map(({ role, content }) => ({ role, content })) : [], reflection: state.reflection || '',
      conversationMessages: conversation?.messages.map(({ id, role, content, stage, status, imageId }) => ({ id, role, content, stage, status, imageId })) || [],
      practices: sets.filter(set => Array.isArray(set.submittedAnswers)).map(set => ({ attempt: set.attempt, results: (set.submittedAnswers as any[]).map(({ title, answer, correct, correctAnswer, analysis, diagram }) => ({ title, answer, correct, correctAnswer, analysis, diagram })) })) }
  }

  async coachingMessageImage(userId: number, id: number, imageId: number) {
    await this.ownedQuestion(userId, id)
    const image = await (this.prisma as any).wrongQuestionCoachingImage.findFirst({ where: { id: imageId, wrongQuestionId: id } })
    if (!image) throw new NotFoundException('图片不存在')
    return { mimeType: image.mimeType, data: image.data as Buffer }
  }

  async coachingImage(userId: number, id: number, file: UploadedImage, body: any) {
    const version = Number(body.version)
    learningCommand({ ...body, version })
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    const image = sourceImageData(file.mimetype, await readFile(file.path))
    if (image.data.length > 2 * 1024 * 1024) throw new BadRequestException('解题图片请控制在 2MB 以内')
    const caption = typeof body.message === 'string' ? body.message.trim() : ''
    if (caption.length > 4000) throw new BadRequestException('文字不能超过 4000 字')
    const fingerprint = JSON.stringify(['image', version, image.sha256, caption])
    const old = state.learningRequests?.find(item => item.requestId === body.requestId)
    if (old) {
      if (old.fingerprint !== fingerprint) throw new ConflictException('请求内容已变化')
      return this.coaching(userId, id)
    }
    if (version !== state.version || state.dialoguePending) throw new ConflictException('请先同步学习进度或完成上一条请求')
    const result = await this.coach.readCoachingImage(image, { question: this.learningReference(row), messages: state.messages.slice(-20).map(({ role, content }) => ({ role, content })), current: state.dialoguePractice?.rounds.at(-1)?.question, message: caption })
    const content = (caption ? caption + '\n\n' : '') + '我的解题图片（识别待核对）：\n' + result.transcription
    const messages: CoachingState['messages'] = [...state.messages, { role: 'user', content, requestId: body.requestId }, { role: 'assistant', content: result.reply }]
    const practice = state.dialoguePractice ? structuredClone(state.dialoguePractice) : undefined
    const current = practice?.rounds.at(-1)
    // Image interpretation is provisional; assistance cannot count as independent success.
    if (current && !current.closed) current.hinted = true
    await (this.prisma as any).$transaction(async (tx: any) => {
      const saved = await tx.wrongQuestionCoachingImage.create({ data: { wrongQuestionId: id, mimeType: image.mimeType, data: image.data } })
      messages[messages.length - 2].imageId = saved.id
      const next = { ...state, version: state.version + 1, messages, dialoguePractice: practice,
        modelMessages: compactModelMessages([...readModelMessages(state, row), ...messages.slice(-2).map(({ role, content }) => ({ role, content }))]),
        learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] }
      const updated = await saveUploadedCoaching(tx, { id, userId }, { expected: row.coachingState, next: next as any })
      if (!updated.count) throw new ConflictException('学习进度已更新，请同步后继续')
    })
    return this.coaching(userId, id)
  }

  recordConversationLatency(row: CallObservation) { void recordAiCall(this.prisma, row) }

  async recordClientLatency(userId: number, id: number, body: unknown) {
    const data = clientLatency(body)
    if (!await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, select: { id: true } })) throw new NotFoundException('错题不存在')
    this.recordConversationLatency({ operation: `wrongbook_client_${data.stage}`, modelCode: String(data.messageKind), provider: 'internal', route: 'provider_default', streaming: true,
      outcome: data.outcome === 'success' ? 'success' : data.outcome === 'cancelled' ? 'cancelled' : 'failed', elapsedMs: Number(data.elapsedMs), firstContentMs: data.firstContentMs as number | null, details: { ...data, wrongQuestionId: id } })
    return { accepted: true }
  }

  async learningAction(userId: number, id: number, body: any, stream?: ConversationStream) {
    if (typeof body?.action === 'string' && body.action.startsWith('conversation_')) { await this.conversations.action(userId, id, body, stream); return this.coaching(userId, id) }
    learningCommand(body)
    if (!['chat', 'guide', 'explain', 'practice', 'dialogue_start', 'dialogue_pause', 'dialogue_resume', 'dialogue_adjust', 'dialogue_answer', 'dialogue_chat', 'dialogue_cancel', 'navigate'].includes(body.action) || typeof body.message !== 'string' || body.message.length > 4000 || (body.action === 'chat' && !body.message.trim())) throw new BadRequestException('请填写有效的学习请求')
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    const fingerprint = JSON.stringify([body.version, body.action, body.message.trim(), body.viewPhase || null, body.questionId || null])
    const old = state.learningRequests?.find(item => item.requestId === body.requestId)
    if (old) { if (old.fingerprint !== fingerprint) throw new ConflictException('请求内容已变化'); return this.coaching(userId, id) }
    if (state.version !== body.version) throw new ConflictException('学习进度已更新，请同步后继续')
    if (!['dialogue_pause', 'dialogue_cancel'].includes(body.action) && state.dialoguePending && (state.dialoguePending.requestId !== body.requestId || state.dialoguePending.fingerprint !== fingerprint)) throw new ConflictException('有一条练习回答等待处理，请先重试该回答')
    if (body.action === 'dialogue_cancel') {
      const pending = state.dialoguePending
      if (!pending) throw new BadRequestException('当前没有待处理的练习请求')
      await this.saveCoaching(row, { ...state, dialoguePending: undefined, version: state.version + 1,
        learningRequests: [...(state.learningRequests || []), { requestId: pending.requestId, fingerprint: pending.fingerprint }, { requestId: body.requestId, fingerprint }] })
      return this.coaching(userId, id)
    }
    if (body.action === 'navigate') {
      if (!['guide', 'explain', 'practice', 'review'].includes(body.viewPhase)) throw new BadRequestException('请选择学习步骤')
      if (body.viewPhase === 'practice' && !state.dialoguePractice && ['guide', 'explain'].includes(state.phase)) {
        return this.dialogueAction(userId, id, row, state, body, fingerprint, stream)
      }
      const entering = state.viewPhase !== body.viewPhase
      let messages = state.messages
      let modelMessages = readModelMessages(state, row)
      if (entering && ['explain', 'review'].includes(body.viewPhase)) {
        const reply = (await this.coach.discussLearning({ mode: body.viewPhase, messages: [
          ...modelMessages,
          { role: 'user', content: JSON.stringify({ event: 'stage_entered', stage: body.viewPhase, practice: state.dialoguePractice, reflection: state.reflection, instruction: '学生点击进入本阶段，请结合已有学习记录主动发起一个具体问题。' }) },
        ] })).reply
        messages = [...messages, { role: 'assistant', content: reply }]
        modelMessages = compactModelMessages([...modelMessages, { role: 'assistant', content: reply }])
      }
      await this.saveCoaching(row, { ...state, viewPhase: body.viewPhase, messages, modelMessages,
        ...(body.viewPhase === 'practice' && state.dialoguePractice?.status === 'paused' ? { dialoguePractice: { ...state.dialoguePractice, status: 'active' as const } } : {}),
        ...(body.viewPhase !== 'practice' && state.dialoguePractice?.status === 'active' ? { dialoguePractice: { ...state.dialoguePractice, status: 'paused' as const } } : {}), version: state.version + 1,
        learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] })
      return this.coaching(userId, id)
    }
    if (body.action.startsWith('dialogue_') || (body.action === 'chat' && state.dialoguePractice?.status === 'active')) {
      return this.dialogueAction(userId, id, row, state, body, fingerprint, stream)
    }
    // Browsing or discussing a completed round never changes its completion facts.
    const messages = [...state.messages]
    if (body.message.trim()) messages.push({ role: 'user', content: body.message.trim(), requestId: body.requestId })
    let next: CoachingState['phase'] = body.action === 'chat' ? state.phase : body.action
    let reply = ''
    let modelMessages = readModelMessages(state, row)
    if (body.message.trim()) modelMessages.push({ role: 'user', content: body.message.trim() })
    if (body.action === 'chat') {
      // Re-read only the grade for every turn; never forward the student's profile object.
      const discussionMessages: CoachingModelMessage[] = [{ role: 'user', content: JSON.stringify({ learnerGrade: row.user?.studentProfile?.grade?.name || null, viewingStage: state.viewPhase || state.phase }) }, ...modelMessages]
      if (stream) {
        for await (const chunk of this.coach.discussLearningStream({ mode: state.viewPhase || next, messages: discussionMessages }, stream.signal)) {
          stream.signal.throwIfAborted()
          reply += chunk
          stream.onDelta(chunk)
        }
        reply = learningDisplayText(reply.trim())
        if (!reply) throw new ServiceUnavailableException('回复不完整，请重试')
      } else reply = (await this.coach.discussLearning({ mode: state.viewPhase || next, messages: discussionMessages })).reply
      modelMessages.push({ role: 'assistant', content: reply })
    } else reply = body.action === 'explain' ? '试着用自己的话解释这道题的关键理由。前面已经讲清的不用重说；也可以直接进入变式练习。'
      : body.action === 'practice' ? '你选择进入变式练习。先独立做一道，答对就结束本轮；这次切换不代表复述通过或长期掌握。' : '可以对照学习地图，告诉我还有哪里不清楚。'
    stream?.signal.throwIfAborted()
    messages.push({ role: 'assistant', content: reply })
    await this.saveCoaching(row, { ...state, version: state.version + 1, phase: next, messages, ...(body.action === 'practice' && state.dialoguePractice?.status === 'active' ? { dialoguePractice: { ...state.dialoguePractice, status: 'paused' as const } } : {}), modelMessages: compactModelMessages(modelMessages), learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] })
    return this.coaching(userId, id)
  }

  private async dialogueAction(userId: number, id: number, row: any, state: CoachingState, body: any, fingerprint: string, stream?: { onDelta: (content: string) => void; signal: AbortSignal }) {
    if (!['guide', 'explain'].includes(state.phase)) throw new BadRequestException('请先返回教练对话')
    const practice: DialoguePractice = structuredClone(state.dialoguePractice || { status: 'active', target: '', rounds: [] })
    if (body.action === 'dialogue_pause' || body.action === 'dialogue_resume') {
      if ((!state.dialoguePractice && !state.dialoguePending) || practice.status === 'complete') throw new BadRequestException('当前没有可暂停或继续的练习')
      practice.status = body.action === 'dialogue_pause' ? 'paused' : 'active'
      const pending = state.dialoguePending
      if (pending) practice.draftAnswer = pending.message
      else if (body.action === 'dialogue_pause') practice.draftAnswer = body.message
      await this.saveCoaching(row, { ...state, dialoguePending: undefined, version: state.version + 1, dialoguePractice: practice,
        messages: pending?.message ? [...state.messages, { role: 'user', content: pending.message, requestId: pending.requestId }, { role: 'assistant', content: '练习已暂停，这条回答尚未评估。继续练习时可以重新提交。' }] : state.messages,
        learningRequests: [...(state.learningRequests || []), ...(pending ? [{ requestId: pending.requestId, fingerprint: pending.fingerprint }] : []), { requestId: body.requestId, fingerprint }] })
      return this.coaching(userId, id)
    }
    if (body.action === 'dialogue_start' && state.dialoguePractice && practice.status !== 'complete' && !state.dialoguePending) throw new ConflictException('已有练习，请继续当前练习')
    if (body.action === 'dialogue_start' && practice.status === 'complete') { practice.sessionStart = practice.rounds.length; practice.target = ''; practice.endReason = undefined }
    const activeQuestion = practice.rounds.at(-1)
    if (body.action === 'dialogue_answer') {
      if (practice.status !== 'active' || !activeQuestion || activeQuestion.closed || body.questionId !== activeQuestion.id || !body.message.trim()) throw new ConflictException('题目已变化，请同步后再提交')
      if (activeQuestion.question.options?.length) {
        const labels = body.message.split(',').map((v: string) => v.trim())
        if ((!activeQuestion.question.multiple && labels.length !== 1) || new Set(labels).size !== labels.length || labels.some((label: string) => !activeQuestion.question.options!.some(option => option.label === label))) throw new BadRequestException('请选择有效选项')
      }
    }
    const adjusting = body.action === 'dialogue_adjust' || /^(?:请)?(?:难一点|简单一点|换一道)[。！!\s]*$/.test(body.message.trim())
    if (adjusting && activeQuestion && !activeQuestion.closed) activeQuestion.closed = true
    practice.status = 'active'
    // Persist the original response before model evaluation; retries reuse this exact command.
    if (!state.dialoguePending) {
      const pending = { ...state, dialoguePending: { ...(body.viewPhase ? { viewPhase: body.viewPhase } : {}), ...(body.questionId ? { questionId: body.questionId } : {}), requestId: body.requestId, fingerprint, message: body.message.trim(), action: body.action } }
      await this.saveCoaching(row, pending)
      row.coachingState = pending
      state = pending
    }
    stream?.signal.throwIfAborted()
    const result = await this.coach.dialoguePracticeTurn({ question: this.learningReference(row), learningMap: state.learningMap?.content,
      messages: state.messages.slice(-30).map(({ role, content }) => ({ role, content })), practice, progress: dialogueProgress(practice), message: body.message.trim() || '请根据前面的对话，针对我需要掌握的知识出题练习。', intent: adjusting ? 'replace_without_assessment' : body.action === 'dialogue_answer' ? 'submit_answer' : !activeQuestion || activeQuestion.closed ? 'start_practice' : 'conversation' })
    stream?.signal.throwIfAborted()
    if (body.action === 'dialogue_chat' && !adjusting && result.assessment) {
      result.assessment = null
      result.question = null
      result.reply = '如果这是你的作答，请点击题目卡上的“提交答案”。也可以继续问我哪里不懂。'
    }
    if (adjusting && (result.assessment || !result.question)) throw new ServiceUnavailableException('换题未完成，原题仍保留，请重试')
    const current = practice.rounds.at(-1)
    if (result.assessment && current && body.action === 'dialogue_answer' && current.question.options?.length) {
      const correct = body.message.split(',').map((label: string) => label.trim()).sort().join(',') === current.question.answer
      if ((result.assessment.verdict === 'correct') !== correct) result.assessment.feedback = correct ? '这道题选对了。' : '这道题还需要检查：' + current.question.rubric
      result.assessment.verdict = correct ? 'correct' : 'incorrect'
    }
    if (result.assessment && current) {
      const independent = !current.hinted
      current.responses.push({ ...result.assessment, independent, answer: body.message.trim(), requestId: body.requestId })
      // A submitted question counts only once; further explanation cannot become a second success.
      current.closed = true
    } else if (current && !current.closed && result.hintProvided) current.hinted = true
    practice.draftAnswer = undefined
    practice.target ||= result.target
    const progress = dialogueProgress(practice)
    practice.endReason = progress.stop || undefined
    practice.status = progress.stop ? 'complete' : 'active'
    practice.conclusion = progress.stop === 'passed' ? '已连续独立答对两道，本次检验通过，之后再复习巩固。'
      : progress.stop === 'needs_review' ? progress.incorrectStreak >= 3 ? '连续三道题需要改正，先暂停出题，回到卡点补讲。' : '本轮已评估五道题，先休息或回看讲解，当前还需巩固。' : undefined
    const nextQuestion = progress.stop ? null : result.question
    if (nextQuestion) {
      if (progress.correctStreak === 1 && nextQuestion.responseMode !== 'open') throw new ServiceUnavailableException('下一题需要检验独立解释或运用，请重试')
      if (practice.rounds.some(round => normalized(round.question.prompt) === normalized(nextQuestion.prompt))) throw new ServiceUnavailableException('新题与之前的练习重复，请重试')
      // A key hint in this turn also disqualifies the immediately proposed task
      // from being counted as an independent success. The model flag alone is
      // not trusted for a newly started practice: explicit guidance in its
      // displayed preface is also a hint.
      practice.rounds.push({ id: body.requestId, question: nextQuestion, hinted: startsGuidedRound(result, current), closed: false, responses: [] })
    }
    const reply = [result.assessment ? result.assessment.feedback : result.reply, practice.conclusion].filter(Boolean).join('\n\n')
    const messages: CoachingState['messages'] = [...state.messages, { role: 'user', content: body.message.trim() || '针对这里练一下', requestId: body.requestId }, { role: 'assistant', content: reply, ...(nextQuestion ? { roundId: body.requestId } : {}) }]
    await this.saveCoaching(row, { ...state, ...(body.action === 'navigate' ? { viewPhase: 'practice' as const } : {}), dialoguePending: undefined, version: state.version + 1, dialoguePractice: practice, messages,
      modelMessages: compactModelMessages([...readModelMessages(state, row), ...messages.slice(-2)]),
      learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] })
    return this.coaching(userId, id)
  }

  async prepareSinglePractice(userId: number, id: number) {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    if (state.phase !== 'practice') throw new BadRequestException('请先进入变式练习')
    const existing = await this.prisma.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId: id }, orderBy: { attempt: 'desc' } })
    if (existing?.status === 'active' || existing?.status === 'mastered') return this.coaching(userId, id)
    const history = await this.learningHistory(userId, id)
    const variant = await this.coach.generateSingleVariant({ question: this.learningReference(row), messages: state.messages.slice(-30), previousPractice: history.practices })
    const priorTitles = history.practices.flatMap(set => set.results.map(item => item.title))
    if ([row.question.title, ...priorTitles].some(title => title && normalized(title) === normalized(variant.title))) throw new ServiceUnavailableException('新题与已做题重复，请重新生成')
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

  async sourceImage(userId: number, id: number) {
    await this.ownedQuestion(userId, id)
    const source = await (this.prisma as any).studentWrongQuestionSourceImage.findFirst({ where: { wrongQuestionId: id }, select: { mimeType: true, data: true, sha256: true } })
    if (!source) throw new NotFoundException('这道题尚未保留原图，请补传原图')
    const checked = sourceImageData(source.mimeType, Buffer.from(source.data))
    if (checked.sha256 !== source.sha256) throw new BadRequestException('原图校验失败，请联系老师')
    return checked
  }

  async supplementSourceImage(userId: number, id: number, image: UploadedImage) {
    await this.ownedQuestion(userId, id)
    const source = sourceImageData(image.mimetype, await readFile(image.path))
    try {
      await (this.prisma as any).studentWrongQuestionSourceImage.create({ data: { ...source, wrongQuestionId: id } })
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('这道题已有原图，请刷新查看')
      throw error
    }
    return this.coaching(userId, id)
  }

  async coachMessage(userId: number, id: number, body: any) {
    if (!body || typeof body !== 'object' || !Number.isSafeInteger(body.version) || typeof body.requestId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(body.requestId) || typeof body.message !== 'string' || !body.message.trim() || body.message.length > 4000) throw new BadRequestException('请填写你的思路（不超过4000字）')
    const row = await this.ownedQuestion(userId, id)
    const state = readCoaching(row.coachingState)
    const previous = state.messages.find(item => item.requestId === body.requestId)
    if (previous) { if (previous.content !== body.message.trim()) throw new ConflictException('本次请求内容已变化，请重新发送'); return this.coaching(userId, id) }
    if (state.version !== body.version) throw new ConflictException('学习进度已更新，请刷新后继续')
    if (state.phase === 'review') throw new BadRequestException('本轮练习已完成，请填写学习反思')
    const messages: CoachingState['messages'] = [...state.messages, { role: 'user', content: body.message.trim(), requestId: body.requestId }]
    const compactAnswer = normalized(body.message.replace(/^(我的答案是|答案是|答案选|我选|选|结果是)\s*/, '').replace(/[，。！？、,!！?]/g, ''))
    const answerOnly = [row.correctAnswer, ...row.question.options.flatMap(option => [option.label, option.content])].some(answer => answer && normalized(answer) === compactAnswer)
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
    const row = await this.ownedQuestion(userId, id)
    const state = readCoaching(row.coachingState)
    if (state.phase !== 'practice') throw new BadRequestException('先完成引导和思路讲解，再开始练习')
    const snapshot = await this.coaching(userId, id)
    if (snapshot.phase === 'review') return snapshot
    await this.submitTraining(userId, id, body)
    return this.coaching(userId, id)
  }

  async reflectCoaching(userId: number, id: number, body: any) {
    if (typeof body?.reflection !== 'string' || !body.reflection.trim() || body.reflection.length > 2000) throw new BadRequestException('请填写本次反思和下次行动')
    const row = await this.ownedQuestion(userId, id)
    const snapshot = await this.coaching(userId, id)
    if (snapshot.phase !== 'review' && snapshot.viewPhase !== 'review') throw new BadRequestException('请先进入反思回顾')
    const state = readCoaching(row.coachingState)
    await this.saveCoaching(row, { ...state, version: state.version + 1, reflection: body.reflection.trim() })
    return this.coaching(userId, id)
  }

  async submitTraining(userId: number, wrongQuestionId: number, body: unknown) {
    const answers = trainingAnswers(body)
    const outcome = await (this.prisma as any).$transaction(async (tx: any) => {
      const wrong = await tx.wrongQuestion.findFirst({ where: { id: wrongQuestionId, userId }, select: { coachingState: true } })
      if (!wrong) throw new NotFoundException('错题不存在')
      if (wrong.coachingState && readCoaching(wrong.coachingState).phase !== 'practice') throw new BadRequestException('先完成引导和思路讲解，再开始练习')
      const set = await tx.studentUploadedWrongQuestionTrainingSet.findFirst({ where: { userId, wrongQuestionId, status: 'active' }, orderBy: { attempt: 'desc' } })
      if (!set) throw new NotFoundException('当前没有待完成的变式训练')
      const ids = questionIds(set.questionIds)
      if (answers.length !== 5 || new Set(answers.map(item => item.questionId)).size !== 5 || answers.some(item => !ids.includes(item.questionId))) throw new BadRequestException('请完成当前全部五道训练题')
      const claimed = await tx.studentUploadedWrongQuestionTrainingSet.updateMany({ where: { id: set.id, status: 'active' }, data: { status: 'grading' } })
      if (claimed.count !== 1) throw new ConflictException('本轮结果已更新，请同步学习进度')
      const questions = await tx.question.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, options: { select: { label: true, content: true } }, correctAnswer: true, analysis: true } })
      if (questions.length !== 5) throw new BadRequestException('训练题数据不完整，请重新生成')
      const results = ids.map(id => {
        const question = questions.find((item: any) => item.id === id)!
        const answer = answers.find(item => item.questionId === id)!.answer
        return { questionId: id, title: question.title || '', options: question.options || [], answer, correct: normalized(answer) === normalized(question.correctAnswer), correctAnswer: question.correctAnswer, analysis: question.analysis || '' }
      })
      const mastered = results.every(item => item.correct)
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

function readCoaching(value: any): CoachingState {
  if (!value) return newCoaching()
  if (!Number.isSafeInteger(value.version) || !['guide', 'explain', 'practice', 'review'].includes(value.phase) || !Array.isArray(value.messages) || value.messages.some((message: any) => !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) throw new BadRequestException('学习记录格式不完整，请联系老师')
  if (value.modelMessages !== undefined && (!Array.isArray(value.modelMessages) || value.modelMessages.some((message: any) => !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string'))) throw new BadRequestException('学习记录格式不完整，请联系老师')
  const state = structuredClone(value)
  if (state.learningMap?.content) state.learningMap.content = learningDisplayText(state.learningMap.content)
  return state
}

async function publicBank(tx: any, userId: number, subjectId?: number) {
  const existing = await tx.questionBank.findFirst({ where: { name: '学生上传公共题库', subjectId: subjectId || null }, select: { id: true } })
  return existing || tx.questionBank.create({ data: { name: '学生上传公共题库', description: '仅展示“学生上传”的已确认题目；上传者身份和作答记录不公开。', subjectId: subjectId || null, status: 1, createdById: userId }, select: { id: true } })
}
async function createQuestion(tx: any, bankId: number, userId: number, item: Pick<UploadedWrongQuestionCard, 'title' | 'type' | 'difficulty' | 'correctAnswer' | 'analysis' | 'options'> | UploadedWrongQuestionVariant, meta: { sourceLabel: string; sourceRef: string; subjectId?: number | null; knowledgePointId?: number | null; chapterId?: number | null; knowledgePointLabels?: string[] }) {
  const optionRows = item.options.map((option, sortOrder) => ({ label: option.label, content: option.content, isCorrect: item.correctAnswer.split(/[,，、\s]+/).includes(option.label) || option.content === item.correctAnswer ? 1 : 0, sortOrder }))
  return tx.question.create({ data: {
    questionBankId: bankId, type: item.type, title: item.title, correctAnswer: item.correctAnswer, analysis: item.analysis || null, difficulty: item.difficulty, status: 1,
    origin: 'student_uploaded', sourceRef: meta.sourceRef, sourceLabel: meta.sourceLabel, reviewStatus: 'approved', reviewVersion: 1, authoringState: 'published_ready', createdById: userId,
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
function normalized(value: string) { return value.replace(/\s+/g, '').toUpperCase() }
function isCard(value: unknown): value is UploadedWrongQuestionCard { return !!value && typeof value === 'object' && 'variants' in value }
function validCard(value: unknown): UploadedWrongQuestionCard { if (!isCard(value) || !Array.isArray(value.variants) || ![0, 5].includes(value.variants.length) || !value.title || (value.variants.length > 0 && !hasRequiredVariantMix(value.variants))) throw new BadRequestException('错题识别卡内容不完整，请重新上传'); return structuredClone(value) }
function hasRequiredVariantMix(variants: UploadedWrongQuestionVariant[]) { const counts = variants.reduce((result, item) => ({ ...result, [item.level || 'missing']: (result[item.level || 'missing'] || 0) + 1 }), {} as Record<string, number>); return counts.basic === 2 && counts.intermediate === 2 && counts.advanced === 1 && Object.keys(counts).length === 3 }
function questionHash(item: Pick<UploadedWrongQuestionCard, 'title' | 'type' | 'difficulty' | 'correctAnswer' | 'options'> | UploadedWrongQuestionVariant) { return createHash('sha256').update(JSON.stringify({ title: item.title, type: item.type, difficulty: item.difficulty, correctAnswer: item.correctAnswer, options: item.options })).digest('hex') }

function uploadedQuestionContext(card: Pick<UploadedWrongQuestionCard, 'title' | 'type' | 'options' | 'userAnswer' | 'correctAnswer' | 'analysis' | 'knowledgePoints' | 'stepHints' | 'pitfalls' | 'remediation'>): CoachingModelMessage {
  return { role: 'user', content: JSON.stringify({ title: card.title, type: card.type, options: card.options, originalAnswer: card.userAnswer, correctAnswer: card.correctAnswer, analysis: card.analysis, knowledgePoints: card.knowledgePoints, stepHints: card.stepHints, pitfalls: card.pitfalls, remediation: card.remediation }) }
}
// Match only the exact old generated template; keep genuine saved AI explanations.
function isLegacyHintMap(row: any, state: CoachingState): boolean {
  return !!state.learningMap && state.learningMap.content === savedUploadedLearningMap(row)
}
function savedUploadedLearningMap(row: any): string | null {
  const card = row.uploadCoachCard as Partial<UploadedWrongQuestionCard> | null
  const answer = learningDisplayText(String(row.correctAnswer || card?.correctAnswer || '').trim())
  if (!answer) return null
  const values = (items: unknown) => Array.isArray(items) ? items.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map(learningDisplayText) : []
  const knowledge = values(card?.knowledgePoints)
  const hints = values(card?.stepHints)
  const pitfalls = values(card?.pitfalls)
  const errorReason = learningDisplayText(String(row.errorReason || '').trim())
  const remediation = learningDisplayText(String(card?.remediation || '').trim())
  const analysis = learningDisplayText(String(row.question?.analysis || card?.analysis || '').trim())
    || (hints.length ? hints.map((hint, index) => `${index + 1}. ${hint}`).join('\n') : remediation || '根据题目条件逐步验证，再得到最终答案。')
  return ['## 最终答案', answer, '## 关键知识', knowledge.length ? knowledge.join('、') : '结合题目条件，先找出能够直接使用的已知关系。', '## 完整解题', '### 解题思路', analysis, '## 易错点', pitfalls.length ? pitfalls.map(item => `- ${item}`).join('\n') : (errorReason ? `- ${errorReason}` : '- 每一步都核对题目条件与等式两边是否对应。'), '## 怎样检查', hints.length ? hints.map(item => `- ${item}`).join('\n') : (remediation ? `- ${remediation}` : '- 把结论代回题目条件，逐项核对。')].join('\n\n')
}
function readModelMessages(state: CoachingState, row: any): CoachingModelMessage[] {
  if (Array.isArray(state.modelMessages) && state.modelMessages.length) return state.modelMessages.map(item => ({ role: item.role, content: item.content }))
  const card = row.uploadCoachCard as Partial<UploadedWrongQuestionCard> | null
  const source = card ? uploadedQuestionContext({ title: row.question.title, type: row.question.type, options: row.question.options, userAnswer: row.userAnswer, correctAnswer: row.correctAnswer, analysis: row.question.analysis || '', knowledgePoints: card.knowledgePoints || [], stepHints: card.stepHints || [], pitfalls: card.pitfalls || [], remediation: card.remediation || '' }) : { role: 'user' as const, content: JSON.stringify({ title: row.question.title, options: row.question.options, correctAnswer: row.correctAnswer }) }
  return state.learningMap?.content ? [source, { role: 'assistant', content: state.learningMap.content }] : [source]
}
function appendModelMessages(state: CoachingState, row: any, map: string) {
  const messages = readModelMessages(state, row).filter(message => !isLegacyHintMap(row, state) || message.role !== 'assistant' || message.content !== state.learningMap?.content)
  return compactModelMessages([...messages, { role: 'assistant', content: map }])
}
function compactModelMessages(messages: CoachingModelMessage[]) { return messages.length <= 32 ? messages : [...messages.slice(0, 2), ...messages.slice(-30)] }

function learningCommand(body: any) { if (!body || !Number.isSafeInteger(body.version) || body.version < 0 || typeof body.requestId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(body.requestId)) throw new BadRequestException('学习请求格式不正确') }
