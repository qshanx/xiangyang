import { BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common'
import { readFile } from 'node:fs/promises'
import type { CoachTarget, CoachingContext, QuestionCoachingStore, SourceImagePurpose } from './question-coaching.store'
import type { ConversationStream, WrongQuestionConversation } from '../wrong-question-conversation'
import { canRejudgePhotoChoice, dialogueProgress, isRepeatedDialogueQuestion, publicDialoguePractice, startsGuidedRound, type DialoguePractice, type DialogueQuestion } from '../wrong-question-dialogue-practice'
import { readCoachJudgment, validateCoachAnswer } from '../wrong-question-card-protocol'
import { objectivePracticeType, objectiveStemRequiresReason } from '../objective-practice-grading'
import { validatedSourceImageData } from '../wrong-question-source-image'
import { StudentWrongQuestionAiAnalysisService, learningDisplayText, type UploadedWrongQuestionCard, type UploadedWrongQuestionGeometryDiagram } from '../student-wrong-question-ai-analysis.service'
import { TEACH_BACK_QUOTE_KEYS, type WrongQuestionTeachBack } from '../wrong-question-teachback-assessment'
import type { UploadedWrongQuestionLearningMapStreamEvent } from '../student-uploaded-wrong-question.service'
import type { WrongQuestionLatency } from '../wrong-question-latency'
import { readLearningMapSteps, type LearningMapStep } from '../wrong-question-map-steps'
import { WrongQuestionAnalysisUnavailableError } from '../wrong-question-ai-errors'
import { photoCalculationReview } from '../photo-study/photo-calculation-review'
import { solvePhotoMileageLearningMap } from '../photo-study/photo-mileage-learning-map'

type UploadedImage = { path: string; mimetype: string; buffer?: Buffer }

export type CoachingEvaluation = {
  version: number; requestId: string; recordedAt: string; protocolVersion: string
  phaseBefore: CoachingState['phase']; phaseAfter: CoachingState['phase']; teachBackStartIndex?: number
  verdict: WrongQuestionTeachBack['verdict'] | 'guided' | 'manual'; gap: string
  evidence: Partial<Record<typeof TEACH_BACK_QUOTE_KEYS[number], { messageIndex: number; start: number; end: number }>>
}
export type CoachingModelMessage = { role: 'user' | 'assistant'; content: string }
type CoachingLearningMap = { content: string; recordedAt: string; diagram?: UploadedWrongQuestionGeometryDiagram; steps?: LearningMapStep[] }
type LearningReceipt = { requestId: string; fingerprint: string; acceptedAt?: string }
export type CoachingState = { historicalVersion?: boolean; completion?: { requestId: string; completedAt: string }; learningMapContext?: string; learningMapHistory?: CoachingLearningMap[]; imageUploads?: Array<{ requestId: string; imageId: number; sha256: string }>; conversation?: WrongQuestionConversation; viewPhase?: 'guide' | 'explain' | 'practice' | 'review'; dialoguePractice?: DialoguePractice; dialoguePending?: LearningReceipt & { questionId?: string; message: string; action: string }; learningMap?: CoachingLearningMap; learningRequests?: LearningReceipt[]; modelMessages?: CoachingModelMessage[]; version: number; phase: 'guide' | 'explain' | 'practice' | 'review'; messages: Array<{ role: 'user' | 'assistant'; content: string; imageId?: number; roundId?: string; requestId?: string }>; reflection?: string; teachBackStartIndex?: number; evaluations?: CoachingEvaluation[] }
export const newCoaching = (modelMessages: CoachingModelMessage[] = []): CoachingState => ({ version: 0, phase: 'guide', modelMessages, messages: [{ role: 'assistant', content: '这道题的讲解与对话会保存在这里。哪里不懂可以随时问，也可以直接进入变式练习。' }] })

const adjustPracticeMessage = /^(?:请)?(?:难一点|简单一点|换一道)[。！!\s]*$/
const continuePracticeMessage = /^(?:请)?继续练习[。！!\s]*$/

// Marker for an ordinary desktop photo reply refused before any output or save.
// A generic 503 may instead come from the write or from reading back its receipt.
export class PhotoReplyRejected extends ServiceUnavailableException {}

export class QuestionCoachingService {
  private readonly learningMapPreparations = new Map<string, Promise<unknown>>()
  private readonly dialogueRequests = new Map<string, Promise<unknown>>()
  constructor(private readonly store: QuestionCoachingStore, private readonly coach: StudentWrongQuestionAiAnalysisService) {}
  private ownedQuestion(userId: number, target: CoachTarget) { return this.store.load(userId, target) }
  sourceImage(userId: number, target: CoachTarget, purpose?: SourceImagePurpose) { return this.store.readSourceImage(userId, target, purpose) }
  private coachingMessages(row: CoachingContext, state: CoachingState) {
    // Attach existing text-only rounds to their original assistant message without rewriting stored history.
    return state.messages.map((message): CoachingState['messages'][number] & { acceptedAt?: string } => {
      if (message.role === 'user') {
        const { roundId, ...unbound } = message
        if (typeof message.requestId !== 'string' || !message.requestId.trim()) return unbound
        const matches = state.dialoguePractice?.rounds.flatMap(round => round.responses.filter(response => response.requestId === message.requestId).map(response => ({ round, response }))) || []
        if (matches.length) {
          const match = matches.length === 1 ? matches[0] : undefined
          return match && match.response.answer === message.content && typeof match.round.id === 'string' && match.round.id.trim() && (roundId === undefined || roundId === match.round.id)
            ? { ...unbound, roundId: match.round.id, ...answerTime(state, match.round.id, match.response) } : unbound
        }
        // A failed grading command can have a saved submission without a verdict.
        if (message.imageId !== undefined || !(row.photoStudyOrigin || row.target.kind === 'photo-session')) return unbound
        const requests = state.learningRequests?.filter(item => item.requestId === message.requestId)
        if (requests?.length !== 1 || message.content !== message.content.trim()) return unbound
        const request = { requestId: message.requestId, answer: message.content }
        const rounds = state.dialoguePractice?.rounds.filter(round => round.question.questionType === 'fill_blank'
          && !!round.question.blanks?.length && hasDialogueAnswerReceipt(state, round.id, request))
        const failedRoundId = rounds?.length === 1 ? rounds[0].id : undefined
        return failedRoundId && (roundId === undefined || failedRoundId === roundId) ? { ...unbound, roundId: failedRoundId, ...answerTime(state, failedRoundId, request) } : unbound
      }
      if (message.role !== 'assistant' || message.roundId) return message
      const round = state.dialoguePractice?.rounds.find(item => message.content.includes(item.question.prompt))
      return round ? { ...message, roundId: round.id } : message
    })
  }
  async coaching(userId: number, id: CoachTarget) {
    const row = await this.ownedQuestion(userId, id)
    const state = readCoaching(row.coachingState)
    const lastSet = !state.conversation && (state.phase === 'practice' || state.phase === 'review') ? await row.readTraining() : null
    if (lastSet?.status === 'mastered') state.phase = 'review'
    const card = row.uploadCoachCard as any
    const points = row.question.knowledgePoints.map(link => link.knowledgePoint.name)
    const source = row.hasSourceImage
    const { reportProgress: _progress, learningMapContext: _mapContext, learningMapHistory: _mapHistory, imageUploads: _images, conversation: _conversation, evaluations: _evaluations, learningRequests: _requests, modelMessages: _modelMessages, dialoguePractice: _dialoguePractice, dialoguePending: _dialoguePending, ...publicState } = state as CoachingState & { reportProgress?: unknown }
    const messages = this.coachingMessages(row, state)
    const last = state.evaluations?.at(-1)
    const conversation = await row.readConversation()
    const completion = conversation?.completion || state.completion
    const staleMap = isStalePhotoMap(row, state)
    if (isLegacyHintMap(row, state) || staleMap) delete publicState.learningMap
    const practice = practiceWithAnswerTimes(state)
    const current = practice?.rounds.at(-1)
    if (current && hasExplicitObjectiveReason(current.responseMode, current.prompt)) current.requireReason = true
    if (current && canCorrectCurrentDesktopPhotoRound(row, state)) current.closed = false
    const practiceView = practice && row.target.kind === 'photo-session' ? {
      ...practice, rounds: practice.rounds.map((round, index) => {
        const saved = state.dialoguePractice!.rounds[index]
        const rejudgeAttemptId = !state.dialoguePending && rejudgeableAttempt(saved, state)?.requestId
        if (round.closed && !rejudgeAttemptId) return round
        const answer = !state.dialoguePending && !state.historicalVersion && !state.completion
          && practice.status === 'active' && round === current && !round.closed
        return { ...round, allowedActions: [
          ...(answer ? ['answer'] : []),
          ...(rejudgeAttemptId ? ['rejudge'] : []),
        ], ...(rejudgeAttemptId ? { rejudgeAttemptId } : {}) }
      }),
    } : practice
    return { wrongQuestionId: row.target.kind === 'wrong-question' ? row.target.id : row.wrongQuestionId ?? null, ...(row.target.kind === 'photo-session' ? { sessionId: row.target.id } : {}), ...publicState, messages, ...(row.desktopPhotoSolve ? { desktopPhotoSolve: true } : {}), completion: completion ? { completedAt: completion.completedAt } : undefined, canComplete: conversation ? (conversation as any).canComplete === true : canCompleteCoaching(state), ...(staleMap ? { learningMapNeedsRefresh: true } : {}), conversation, dialoguePractice: practiceView, dialoguePending: state.dialoguePending ? { questionId: state.dialoguePending.questionId, requestId: state.dialoguePending.requestId, message: state.dialoguePending.message, action: state.dialoguePending.action } : undefined, manualAdvance: last?.verdict === 'manual' && last.phaseAfter === state.phase, question: { hasSourceImage: !!source, ...(card?.diagram ? { diagram: card.diagram } : {}), title: row.question.title, type: row.question.type, subject: row.question.subject?.name || null, difficulty: row.difficulty, options: row.question.options.map(option => ({ label: option.label, content: option.content })), userAnswer: row.userAnswer, knowledgePoints: points.length ? points : Array.isArray(card?.knowledgePoints) ? card.knowledgePoints : [] },
      training: state.phase === 'practice' && lastSet?.status === 'active' ? lastSet.publicTraining : null,
      results: state.phase === 'review' || lastSet?.status === 'retry_required' ? (Array.isArray(lastSet?.submittedAnswers) ? (lastSet!.submittedAnswers as any[]).map(({ requestId: _requestId, version: _version, ...result }) => result) : null) : null }
  }

  async prepareLearningMap(userId: number, id: CoachTarget) {
    const key = `${userId}:${id.kind}:${id.id}`
    const active = this.learningMapPreparations.get(key)
    if (active) {
      await active
      return this.coaching(userId, id)
    }
    const preparation = this.prepareLearningMapOnce(userId, id)
    this.learningMapPreparations.set(key, preparation)
    try { return await preparation }
    finally { if (this.learningMapPreparations.get(key) === preparation) this.learningMapPreparations.delete(key) }
  }

  private async prepareLearningMapOnce(userId: number, id: CoachTarget) {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    requirePhotoReadingMaterial(row)
    if (state.learningMap && !isLegacyHintMap(row, state) && !isStalePhotoMap(row, state)) {
      if (!state.learningMap.steps) {
        const steps = await this.mapSteps(row, state.learningMap.content)
        if (steps) await this.saveCoaching(row, { ...state, version: state.version + 1, learningMap: { ...state.learningMap, steps } })
      }
      return this.coaching(userId, id)
    }
    const checkedMap = checkedPhotoMileageMap(row)
    if (checkedMap) {
      await this.saveCoaching(row, nextLearningMap(row, state, checkedMap))
      return this.coaching(userId, id)
    }
    const reference = this.learningMapReference(row)
    const conversation = await row.readConversation()
    const desktop = desktopExplanation(row)
    const previous = [...(conversation?.messages || [])].reverse().find(message => message.role === 'assistant' && message.stage === 'guide' && message.status === 'complete' && message.content.trim()
      && conversation?.messages.some(request => request.id === message.replyTo && request.role === 'user' && /学习地图/.test(request.content)))
    const completedMap = previous && desktop && photoCalculationReview(desktop).issue(previous.content) ? undefined : previous
    const sourceImage = !completedMap && row.photoStudyOrigin && row.hasSourceImage ? await this.store.readSourceImage(userId, id, 'coaching-model') : undefined
    const content = completedMap?.content || await this.coach.learningMap(reference, row.photoStudyOrigin || row.target.kind === 'photo-session', sourceImage, row.target.kind, !!desktop)
    const next = nextLearningMap(row, state, content)
    if (completedMap) {
      const steps = await this.mapSteps(row, content)
      if (steps) next.learningMap!.steps = steps
    }
    await this.saveCoaching(row, next)
    return this.coaching(userId, id)
  }

  private async mapSteps(row: any, content: string) {
    try {
      return await this.coach.learningMapSteps?.(
        this.learningReference(row), content, row.photoStudyOrigin || row.target.kind === 'photo-session', row.desktopPhotoSolve === true,
      )
    } catch { return undefined } // Optional reading aid must never invalidate the original map.
  }

  async *prepareLearningMapStream(userId: number, id: CoachTarget, signal?: AbortSignal, observation?: WrongQuestionLatency, componentVersion?: string): AsyncIterable<UploadedWrongQuestionLearningMapStreamEvent> {
    signal?.throwIfAborted()
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    requirePhotoReadingMaterial(row)
    observation?.mark('contextReadyMs')
    if (state.learningMap && !isLegacyHintMap(row, state) && !isStalePhotoMap(row, state)) {
      yield { type: 'completed', result: await this.coaching(userId, id) }
      return
    }
    const checkedMap = checkedPhotoMileageMap(row)
    if (checkedMap) {
      await this.saveCoaching(row, nextLearningMap(row, state, checkedMap))
      yield { type: 'completed', result: await this.coaching(userId, id) }
      return
    }
    const answerPreview = learningDisplayText(String(row.correctAnswer || '').trim())
    const desktop = desktopExplanation(row)
    if (answerPreview && !desktop) yield { type: 'answer_preview', content: answerPreview }
    const reference = this.learningMapReference(row)
    const sourceImage = row.photoStudyOrigin && row.hasSourceImage ? await this.store.readSourceImage(userId, id, 'coaching-model') : undefined
    for await (const event of this.coach.learningMapStream(reference, row.photoStudyOrigin || row.target.kind === 'photo-session', signal, observation?.context, sourceImage, row.target.kind, componentVersion, !!desktop)) {
      signal?.throwIfAborted()
      if (event.type === 'first_content') {
        observation?.mark('modelFirstContentMs')
        yield event
        continue
      }
      if (event.type === 'delta') {
        observation?.mark('firstDeltaMs')
        yield event
        continue
      }
      const next = nextLearningMap(row, state, event.content)
      await this.saveCoaching(row, next)
      yield { type: 'completed', result: await this.coaching(userId, id) }
    }
  }

  async prepareLearningMapDiagram(userId: number, id: CoachTarget) {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    if (!state.learningMap || isLegacyHintMap(row, state) || isStalePhotoMap(row, state)) throw new BadRequestException('请先查看完整解题，再绘制讲解图')
    if (state.learningMap.diagram) return this.coaching(userId, id)
    const diagram = await this.coach.learningMapDiagram(this.learningReference(row), row.photoStudyOrigin || row.target.kind === 'photo-session')
    if (!diagram) throw new BadRequestException('这道题没有需要绘制的几何示意图')
    await this.saveCoaching(row, { ...state, version: state.version + 1, learningMap: { ...state.learningMap, diagram } })
    return this.coaching(userId, id)
  }

  async learningHistory(userId: number, id: CoachTarget) {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    const conversation = state.conversation ? await row.readConversation() : null
    const sets = await row.readHistory()
    const staleMap = isStalePhotoMap(row, state)
    return { wrongQuestionId: row.target.kind === 'wrong-question' ? row.target.id : row.wrongQuestionId ?? null, ...(row.target.kind === 'photo-session' ? { sessionId: row.target.id } : {}), dialoguePractice: practiceWithAnswerTimes(state), learningMap: staleMap ? null : state.learningMap || null,
      ...((row.photoStudyOrigin || row.target.kind === 'photo-session') ? { previousLearningMaps: [...(state.learningMapHistory || []), ...(staleMap && state.learningMap ? [state.learningMap] : [])] } : {}),
      messages: row.coachingState ? this.coachingMessages(row, state).map(({ role, content, acceptedAt }) => ({ role, content, ...(acceptedAt ? { acceptedAt } : {}) })) : [], reflection: state.reflection || '', completion: conversation?.completion || (state.completion ? { completedAt: state.completion.completedAt } : undefined),
      conversationMessages: conversation?.messages.map(({ id, role, content, stage, status, imageId }) => ({ id, role, content, stage, status, imageId })) || [],
      practices: sets.filter(set => Array.isArray(set.submittedAnswers)).map(set => ({ attempt: set.attempt, results: (set.submittedAnswers as any[]).map(({ title, answer, correct, correctAnswer, analysis, diagram }) => ({ title, answer, correct, correctAnswer, analysis, diagram })) })) }
  }

  async coachingMessageImage(userId: number, id: CoachTarget, imageId: number) {
    return this.store.readImage(userId, id, imageId)
  }

  async coachingImage(userId: number, id: CoachTarget, file: UploadedImage, body: any) {
    const version = Number(body.version)
    learningCommand({ ...body, version })
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    const image = await validatedSourceImageData(file.mimetype, file.buffer || await readFile(file.path))
    const caption = typeof body.message === 'string' ? body.message.trim() : ''
    if (caption.length > 4000) throw new BadRequestException('文字不能超过 4000 字')
    const fingerprint = JSON.stringify(['image', version, image.sha256, caption])
    const old = state.learningRequests?.find(item => item.requestId === body.requestId)
    if (old) {
      if (old.fingerprint !== fingerprint) throw new ConflictException('请求内容已变化')
      return this.coaching(userId, id)
    }
    if (version !== state.version || state.dialoguePending) throw new ConflictException('请先同步学习进度或完成上一条请求')
    const result = await this.coach.readCoachingImage(image, { question: this.learningReference(row), messages: state.messages.slice(-20).map(({ role, content }) => ({ role, content })), current: dialogueQuestionForModel(state.dialoguePractice?.rounds.at(-1)?.question), message: caption }, row.photoStudyOrigin || row.target.kind === 'photo-session')
    const content = (caption ? caption + '\n\n' : '') + '我的解题图片（识别待核对）：\n' + result.transcription
    const messages: CoachingState['messages'] = [...state.messages, { role: 'user', content, requestId: body.requestId }, { role: 'assistant', content: result.reply }]
    const practice = state.dialoguePractice ? structuredClone(state.dialoguePractice) : undefined
    const current = practice?.rounds.at(-1)
    // Image interpretation is provisional; assistance cannot count as independent success.
    if (current && !current.closed) current.hinted = true
    const next = { ...state, version: state.version + 1, messages, dialoguePractice: practice,
      modelMessages: compactModelMessages([...readModelMessages(state, row), ...messages.slice(-2).map(({ role, content }) => ({ role, content }))]),
      learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] }
    preserveMapContext(row, next)
    await this.store.saveImageAndState(userId, row.target, image, row.coachingState, next, row.coachingRevision)
    return this.coaching(userId, id)
  }

  async learningAction(userId: number, id: CoachTarget, body: any, stream?: ConversationStream) {
    // All callers cross this Interface. The legacy wire format is handled by
    // its persistence Adapter; linked photo targets cannot write legacy history.
    if (typeof body?.action === 'string' && body.action.startsWith('conversation_')) {
      const row = await this.ownedQuestion(userId, id)
      if (row.target.kind !== 'wrong-question' || !row.runConversationAction) throw new ConflictException('此题使用拍题四步辅导，请返回当前学习会话')
      await row.runConversationAction(body, stream)
      return this.coaching(userId, id)
    }
    learningCommand(body)
    if (!['chat', 'guide', 'explain', 'practice', 'dialogue_start', 'dialogue_pause', 'dialogue_resume', 'dialogue_adjust', 'dialogue_answer', 'dialogue_chat', 'dialogue_cancel', 'dialogue_rejudge', 'navigate', 'complete'].includes(body.action) || typeof body.message !== 'string' || body.message.length > 4000 || (body.action === 'chat' && !body.message.trim())) throw new BadRequestException('请填写有效的学习请求')
    const expected = body.action === 'dialogue_pause' ? body.expectedPendingRequestId : undefined
    if (expected != null && (typeof expected !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(expected))) {
      throw new BadRequestException('暂停请求格式不正确')
    }
    // Keep the exact five-field fingerprint for older clients. Explicit null means no pending request was observed.
    const fingerprint = JSON.stringify([body.version, body.action, body.message.trim(), body.viewPhase || null, body.questionId || null,
      ...(expected === undefined ? [] : [expected])])
    if (body.action.startsWith('dialogue_') || body.action === 'navigate') {
      // A retry can arrive before the first request has persisted its receipt.
      // Coalesce only an exact command: a reused requestId with changed content
      // must still be rejected by the durable fingerprint check below.
      const key = JSON.stringify([userId, id.kind, id.id, body.requestId, fingerprint])
      const active = this.dialogueRequests.get(key)
      if (active) {
        await active
        return this.coaching(userId, id)
      }
      const request = this.learningActionOnce(userId, id, body, fingerprint, stream)
      this.dialogueRequests.set(key, request)
      try { return await request }
      finally { if (this.dialogueRequests.get(key) === request) this.dialogueRequests.delete(key) }
    }
    return this.learningActionOnce(userId, id, body, fingerprint, stream)
  }

  private async learningActionOnce(userId: number, id: CoachTarget, body: any, fingerprint: string, stream?: ConversationStream) {
    const row = await this.ownedQuestion(userId, id), state = readCoaching(row.coachingState)
    const old = state.learningRequests?.find(item => item.requestId === body.requestId)
    if (old) { if (old.fingerprint !== fingerprint) throw new ConflictException('请求内容已变化'); return this.coaching(userId, id) }
    if (body.action === 'dialogue_rejudge') {
      return this.rejudgePhotoAnswer(userId, id, row, state, body, fingerprint)
    }
    if (state.version !== body.version) throw new ConflictException('学习进度已更新，请同步后继续')
    if (row.target.kind === 'photo-session' && body.action === 'dialogue_pause' && body.expectedPendingRequestId !== undefined
      && body.expectedPendingRequestId !== (state.dialoguePending?.requestId ?? null)) {
      throw new ConflictException('学习进度已更新，本次暂停未生效，请同步后继续')
    }
    if (!['dialogue_pause', 'dialogue_cancel'].includes(body.action) && state.dialoguePending && (state.dialoguePending.requestId !== body.requestId || state.dialoguePending.fingerprint !== fingerprint)) throw new ConflictException('有一条练习回答等待处理，请先重试该回答')
    if (body.action === 'complete') {
      if (!['practice', 'review'].includes(state.viewPhase || state.phase) || !canCompleteCoaching(state)) throw new BadRequestException('先完成并答对一道变式题')
      const returnToOriginal = row.target.kind === 'photo-session' && body.viewPhase === 'guide'
      await this.saveCoaching(row, { ...state, completion: state.completion || { requestId: body.requestId, completedAt: new Date().toISOString() }, version: state.version + 1,
        ...(returnToOriginal ? { viewPhase: 'guide' as const } : {}),
        ...(returnToOriginal && state.dialoguePractice?.status === 'active'
          ? { dialoguePractice: { ...state.dialoguePractice, status: 'paused' as const } } : {}),
        learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] })
      return this.coaching(userId, id)
    }
    if (body.action === 'dialogue_cancel') {
      const pending = state.dialoguePending
      if (!pending) throw new BadRequestException('当前没有待处理的练习请求')
      await this.saveCoaching(row, { ...state, dialoguePending: undefined, version: state.version + 1,
        learningRequests: [...(state.learningRequests || []), dialogueReceipt(pending), { requestId: body.requestId, fingerprint }] })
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
        const reply = (await this.coach.discussLearning({ mode: body.viewPhase, photoQuestion: desktopExplanation(row), messages: [
          ...modelMessages,
          { role: 'user', content: JSON.stringify({ event: 'stage_entered', stage: body.viewPhase, practice: dialoguePracticeForModel(state.dialoguePractice), reflection: state.reflection, instruction: '学生点击进入本阶段，请结合已有学习记录主动发起一个具体问题。' }) },
        ] }, row.photoStudyOrigin || row.target.kind === 'photo-session', row.target.kind)).reply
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
        stream.observation?.mark('contextReadyMs')
        const mode = state.viewPhase || next
        const photoQuestion = desktopExplanation(row)
        try {
          for await (const chunk of this.coach.discussLearningStream({ mode, photoQuestion, messages: discussionMessages,
            observation: stream.observation?.context, targetKind: row.target.kind }, stream.signal, row.photoStudyOrigin || row.target.kind === 'photo-session')) {
            stream.signal.throwIfAborted()
            stream.observation?.mark('firstDeltaMs')
            reply += chunk
            stream.onDelta(chunk)
          }
        } catch (error) {
          if (photoQuestion && mode !== 'practice' && !reply && !stream.signal.aborted && error instanceof WrongQuestionAnalysisUnavailableError) {
            throw new PhotoReplyRejected(error.message)
          }
          throw error
        }
        if (photoQuestion && mode !== 'practice' && !reply && !stream.signal.aborted) throw new PhotoReplyRejected('回复不完整，请重试')
        reply = learningDisplayText(reply.trim())
        if (!reply) throw new ServiceUnavailableException('回复不完整，请重试')
      } else reply = (await this.coach.discussLearning({ mode: state.viewPhase || next, photoQuestion: desktopExplanation(row), messages: discussionMessages }, row.photoStudyOrigin || row.target.kind === 'photo-session', row.target.kind)).reply
      modelMessages.push({ role: 'assistant', content: reply })
    } else reply = body.action === 'explain' ? '试着用自己的话解释这道题的关键理由。前面已经讲清的不用重说；也可以直接进入变式练习。'
      : body.action === 'practice' ? '你选择进入变式练习。先独立做一道，答对就结束本轮；这次切换不代表复述通过或长期掌握。' : '可以对照学习地图，告诉我还有哪里不清楚。'
    stream?.signal.throwIfAborted()
    messages.push({ role: 'assistant', content: reply })
    await this.saveCoaching(row, { ...state, version: state.version + 1, phase: next, messages, ...(body.action === 'practice' && state.dialoguePractice?.status === 'active' ? { dialoguePractice: { ...state.dialoguePractice, status: 'paused' as const } } : {}), modelMessages: compactModelMessages(modelMessages), learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] })
    return this.coaching(userId, id)
  }

  async reflectCoaching(userId: number, id: CoachTarget, body: any) {
    if (typeof body?.reflection !== 'string' || !body.reflection.trim() || body.reflection.length > 2000) throw new BadRequestException('请填写本次反思和下次行动')
    const row = await this.ownedQuestion(userId, id)
    const snapshot = await this.coaching(userId, id)
    if (snapshot.phase !== 'review' && snapshot.viewPhase !== 'review') throw new BadRequestException('请先进入反思回顾')
    const state = readCoaching(row.coachingState)
    await this.saveCoaching(row, { ...state, version: state.version + 1, reflection: body.reflection.trim() })
    return this.coaching(userId, id)
  }

  private learningMapReference(row: CoachingContext) {
    const reference = this.learningReference(row)
    const sourceCheck = photoMapSourceCheck(row)
    if (sourceCheck) {
      const { title, type, subject, options, grade, correctAnswer } = reference
      return { sourceCheck, title, type, subject, options, grade, correctAnswer }
    }
    if (row.desktopPhotoSolve && row.target.kind === 'photo-session' && reference.subject === '英语' && !row.correctAnswer.trim()) {
      const { originalAnswer: _unverifiedAnswer, ...withoutOriginalAnswer } = reference
      return withoutOriginalAnswer
    }
    return reference
  }

  private learningReference(row: any) {
    return { title: row.question.title, type: row.question.type, options: row.question.options.map(({ label, content }: any) => ({ label, content })), originalAnswer: row.userAnswer, correctAnswer: row.correctAnswer, ...(row.uploadCoachCard?.originalVerdict ? { originalVerdict: row.uploadCoachCard.originalVerdict, studyIntent: '主动收藏复习，不视为答错' } : {}), analysis: row.question.analysis, subject: row.question.subject?.name, grade: row.user?.studentProfile?.grade?.name || null, difficulty: row.difficulty, knowledgePoints: row.question.knowledgePoints.map((item: any) => item.knowledgePoint.name), savedCard: row.uploadCoachCard ? { stepHints: row.uploadCoachCard.stepHints, pitfalls: row.uploadCoachCard.pitfalls, knowledgePoints: row.uploadCoachCard.knowledgePoints, diagramDescription: row.uploadCoachCard.diagramDescription, diagram: row.uploadCoachCard.diagram } : null }
  }

  private async dialogueAction(userId: number, id: CoachTarget, row: CoachingContext, state: CoachingState, body: any, fingerprint: string, stream?: ConversationStream) {
    if (!['guide', 'explain'].includes(state.phase)) throw new BadRequestException('请先返回教练对话')
    const practice: DialoguePractice = structuredClone(state.dialoguePractice || { status: 'active', target: '', rounds: [] })
    if (body.action === 'dialogue_pause' || body.action === 'dialogue_resume') {
      if ((!state.dialoguePractice && !state.dialoguePending) || practice.status === 'complete') throw new BadRequestException('当前没有可暂停或继续的练习')
      practice.status = body.action === 'dialogue_pause' ? 'paused' : 'active'
      const pending = state.dialoguePending
      const pausedGeneration = row.target.kind === 'photo-session' && pending && (
        ['navigate', 'dialogue_start', 'dialogue_adjust'].includes(pending.action)
        || ['dialogue_chat', 'chat'].includes(pending.action) && (adjustPracticeMessage.test(pending.message) || continuePracticeMessage.test(pending.message))
      )
      const pausedDiscussion = row.target.kind === 'photo-session' && pending && ['dialogue_chat', 'chat'].includes(pending.action)
      if (pending) {
        if (row.target.kind !== 'photo-session' || pending.action === 'dialogue_answer') practice.draftAnswer = pending.message
      } else if (body.action === 'dialogue_pause' && (row.target.kind !== 'photo-session' || body.expectedPendingRequestId === undefined)) {
        // Older clients carried a draft in the pause command. New clients keep unsent text locally.
        practice.draftAnswer = body.message
      }
      const reply = pausedGeneration ? '练习已暂停，本次没有添加新题。'
        : pausedDiscussion ? '练习已暂停，这条提问还没有回复。'
          : '练习已暂停，这条回答尚未评估。继续练习时可以重新提交。'
      await this.saveCoaching(row, { ...state, dialoguePending: undefined, version: state.version + 1, dialoguePractice: practice,
        messages: pending?.message ? [...state.messages, { role: 'user', content: pending.message, requestId: pending.requestId }, { role: 'assistant', content: reply }] : state.messages,
        learningRequests: [...(state.learningRequests || []), ...(pending ? [dialogueReceipt(pending)] : []), { requestId: body.requestId, fingerprint }] })
      return this.coaching(userId, id)
    }
    if (body.action === 'dialogue_start' && state.dialoguePractice && practice.status !== 'complete' && !state.dialoguePending) throw new ConflictException('已有练习，请继续当前练习')
    if (body.action === 'dialogue_start' && practice.status === 'complete') { practice.sessionStart = practice.rounds.length; practice.target = ''; practice.endReason = undefined }
    const activeQuestion = practice.rounds.at(-1)
    const canCorrect = canCorrectCurrentDesktopPhotoRound(row, state)
    const inferredObjectiveReason = body.action === 'dialogue_answer' && activeQuestion && !activeQuestion.question.requireReason
      && hasExplicitObjectiveReason(activeQuestion.question.responseMode, activeQuestion.question.prompt)
    if (activeQuestion && inferredObjectiveReason) {
      const question = activeQuestion.question
      question.requireReason = true
      question.questionType ??= question.responseMode === 'judgment' ? 'true_false' : question.multiple ? 'multiple_choice' : 'single_choice'
    }
    const activeType = activeQuestion?.question.questionType || (activeQuestion?.question.responseMode === 'judgment' ? 'true_false' : undefined)
    const activeJudgment = activeType === 'true_false' ? readCoachJudgment(activeQuestion?.question.options, activeQuestion?.question.answer) : undefined
    if (body.action === 'dialogue_answer') {
      if (practice.status !== 'active' || !activeQuestion || (activeQuestion.closed && !canCorrect) || body.questionId !== activeQuestion.id || !body.message.trim()) throw new ConflictException('题目已变化，请同步后再提交')
      // The model validates an open round. Leave the stored snapshot intact for CAS.
      if (canCorrect) activeQuestion.closed = false
      if (activeType === 'true_false' && !activeJudgment?.answer) throw new BadRequestException('这道判断题暂时无法可靠核对，请继续讨论或换一道练习')
      if (activeType) {
        validateCoachAnswer({ type: activeType, options: activeQuestion.question.options?.map(o => ({ label: o.label, text: o.content })), blanks: activeQuestion.question.blanks, requireReason: activeQuestion.question.requireReason }, body.message.trim())
      } else if (activeQuestion.question.options?.length) {
        const labels = body.message.split(',').map((v: string) => v.trim())
        if ((!activeQuestion.question.multiple && labels.length !== 1) || new Set(labels).size !== labels.length || labels.some((label: string) => !activeQuestion.question.options!.some(option => option.label === label))) throw new BadRequestException('请选择有效选项')
      }
    }
    // An acknowledgement is neither an answer nor a request to end an
    // active photo exercise. Guide from saved state instead of model prose.
    const message = body.message.trim()
    if ((row.photoStudyOrigin || row.target.kind === 'photo-session') && state.dialoguePractice?.status === 'active'
      && body.action === 'dialogue_chat' && /^(好了|好|好的|明白了|懂了|知道了|理解了|会了|我学会了|ok)[。！!\s]*$/i.test(message)) {
      stream?.signal.throwIfAborted()
      const reply = canCompleteCoaching(state) ? '你已答对一道变式题，可以点击“完成本题”，也可以继续练习。'
        : (canCorrect || row.desktopPhotoSolve && activeQuestion?.responses.at(-1)?.verdict === 'unclear') ? '可补充答案后重新提交，或点击“再练一道”换题。'
        : activeQuestion && !activeQuestion.closed ? '请在当前变式题卡上作答，再点击“提交答案”。'
        : '点击“继续练习”做下一道变式题，答对一道后即可完成本题。'
      const messages: CoachingState['messages'] = [...state.messages, { role: 'user', content: message, requestId: body.requestId }, { role: 'assistant', content: reply }]
      await this.saveCoaching(row, { ...state, dialoguePending: undefined, version: state.version + 1, messages,
        modelMessages: compactModelMessages([...readModelMessages(state, row), ...messages.slice(-2)]),
        learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] })
      return this.coaching(userId, id)
    }
    const adjusting = body.action === 'dialogue_adjust' || adjustPracticeMessage.test(message)
    const continuing = continuePracticeMessage.test(message)
    if (adjusting && activeQuestion && !activeQuestion.closed) activeQuestion.closed = true
    practice.status = 'active'
    // Persist the original response before model evaluation; retries reuse this exact command.
    if (!state.dialoguePending) {
      const pending = { ...state, dialoguePending: {
        ...(body.action === 'dialogue_answer' && activeType === 'fill_blank' && (row.photoStudyOrigin || row.target.kind === 'photo-session')
          ? { acceptedAt: new Date().toISOString() } : {}),
        ...(body.viewPhase ? { viewPhase: body.viewPhase } : {}), ...(body.questionId ? { questionId: body.questionId } : {}), requestId: body.requestId, fingerprint, message: body.message.trim(), action: body.action } }
      await this.saveCoaching(row, pending)
      row.coachingState = pending
      state = pending
    }
    const receipt = dialogueReceipt(state.dialoguePending!)
    stream?.signal.throwIfAborted()
    stream?.observation?.mark('contextReadyMs')
    const discussingWithoutQuestion = !activeQuestion && body.action === 'dialogue_chat' && !continuing && (row.photoStudyOrigin || row.target.kind === 'photo-session')
    const regenerateFirstQuestionOnRepair = row.target.kind === 'photo-session' && row.desktopPhotoSolve === true
      && body.action === 'navigate' && body.viewPhase === 'practice' && !state.dialoguePractice && !message
    let result: Awaited<ReturnType<StudentWrongQuestionAiAnalysisService['dialoguePracticeTurn']>>
    try {
      result = await this.coach.dialoguePracticeTurn({ question: this.learningReference(row), learningMap: isStalePhotoMap(row, state) ? undefined : state.learningMap?.content, observation: stream?.observation?.context,
        messages: state.messages.slice(-30).map(({ role, content }) => ({ role, content })), desktopPhotoSolve: row.desktopPhotoSolve, mobilePhotoSolve: row.mobilePhotoSolve, regenerateFirstQuestionOnRepair, verifyObjectiveCards: true, inferredObjectiveReason,
        practice, progress: dialogueProgress(practice), message: message || '请根据前面的对话，针对我需要掌握的知识出题练习。', intent: adjusting ? 'replace_without_assessment' : body.action === 'dialogue_answer' ? 'submit_answer' : discussingWithoutQuestion ? 'conversation' : body.action === 'dialogue_start' || !activeQuestion || activeQuestion.closed && continuing ? 'start_practice' : 'conversation' }, row.photoStudyOrigin || row.target.kind === 'photo-session')
    } catch (error) {
      stream?.signal.throwIfAborted()
      // Only a completed, bounded protocol repair may become a safe discussion
      // response. Transport/authentication failures retain their pending intent.
      if (!(row.photoStudyOrigin || row.target.kind === 'photo-session') || !(error instanceof WrongQuestionAnalysisUnavailableError) || error.failure !== 'dialogue_invalid_payload') throw error
      const safePractice: DialoguePractice = { ...practice, rounds: structuredClone(state.dialoguePractice?.rounds || []),
        ...(body.action === 'dialogue_answer' ? { draftAnswer: body.message.trim() } : {}) }
      const reply = body.action === 'dialogue_answer'
        ? row.desktopPhotoSolve ? '这次暂时无法可靠判定，已保留你的作答。可以重试提交，或点击“再练一道”换题。'
          : '这次作答暂时无法可靠核对，你的回答已保留。可以继续和教练讨论，或换一道练习。'
        : '这道练习暂时没准备好。可以继续和教练讨论，或换一道练习。'
      const messages: CoachingState['messages'] = [...state.messages, { role: 'user', content: body.message.trim() || '针对这里练一下', requestId: body.requestId }, { role: 'assistant', content: reply }]
      await this.saveCoaching(row, { ...state, ...(body.action === 'navigate' ? { viewPhase: 'practice' as const } : {}), dialoguePending: undefined,
        version: state.version + 1, dialoguePractice: safePractice, messages,
        modelMessages: compactModelMessages([...readModelMessages(state, row), ...messages.slice(-2)]),
        learningRequests: [...(state.learningRequests || []), receipt] })
      return this.coaching(userId, id)
    }
    stream?.signal.throwIfAborted()
    if (body.action === 'dialogue_chat' && !adjusting && result.assessment) {
      result.assessment = null
      result.question = null
      result.reply = '如果这是你的作答，请点击题目卡上的“提交答案”。也可以继续问我哪里不懂。'
    }
    if (adjusting && (result.assessment || !result.question)) throw new ServiceUnavailableException('换题未完成，原题仍保留，请重试')
    const current = practice.rounds.at(-1)
    if (result.assessment && !result.independentlyAssessed && current && body.action === 'dialogue_answer'
      && current.question.options?.length && !inferredObjectiveReason && !objectivePracticeType(current.question)) {
      const selected = activeType ? validateCoachAnswer({ type: activeType, options: current.question.options.map(o => ({ label: o.label, text: o.content })), blanks: current.question.blanks, requireReason: current.question.requireReason }, body.message.trim()) : body.message
      const expected = activeType === 'true_false' ? activeJudgment!.answer : current.question.answer
      const correct = selected.split(',').map((label: string) => label.trim()).sort().join(',') === expected
      if (!correct || !current.question.requireReason) {
        if ((result.assessment.verdict === 'correct') !== correct) result.assessment.feedback = correct ? '这道题选对了。' : '这道题还需要检查：' + current.question.rubric
        result.assessment.verdict = correct ? 'correct' : 'incorrect'
      }
    }
    const failedDesktopAnswer = body.action === 'dialogue_answer' && result.assessment?.verdict === 'incorrect' && isEditableDesktopPhotoSession(row, state)
    if (result.assessment && current) {
      const independent = !current.hinted && !canCorrect
      current.responses.push({ ...result.assessment, independent, answer: body.message.trim(), requestId: body.requestId })
      current.closed = canCorrect || result.assessment.verdict !== 'unclear'
    }
    if (current && !current.closed && result.hintProvided) current.hinted = true
    practice.draftAnswer = undefined
    practice.target ||= result.target
    const progress = dialogueProgress(practice)
    practice.endReason = progress.stop || undefined
    practice.status = progress.stop ? 'complete' : 'active'
    practice.conclusion = progress.stop === 'passed' ? '已连续独立答对两道，本次检验通过，之后再复习巩固。'
      : progress.stop === 'needs_review' ? progress.incorrectStreak >= 3 ? '连续三道题需要改正，先暂停出题，回到卡点补讲。' : '本轮已评估五道题，先休息或回看讲解，当前还需巩固。' : undefined
    const unresolvedPhotoAnswer = row.target.kind === 'photo-session' && result.assessment?.verdict === 'unclear'
    const nextQuestion = progress.stop || failedDesktopAnswer || unresolvedPhotoAnswer ? null : result.question
    if (nextQuestion) {
      if (progress.correctStreak === 1 && nextQuestion.responseMode !== 'open') throw new ServiceUnavailableException('下一题需要检验独立解释或运用，请重试')
      if (practice.rounds.some(round => isRepeatedDialogueQuestion(nextQuestion, round.question))) throw new ServiceUnavailableException('新题与之前的练习重复，请重试')
      // A key hint in this turn also disqualifies the immediately proposed task
      // from being counted as an independent success. The model flag alone is
      // not trusted for a newly started practice: explicit guidance in its
      // displayed preface is also a hint.
      practice.rounds.push({ id: body.requestId, question: nextQuestion, hinted: startsGuidedRound(result, current), closed: false, responses: [] })
    }
    const recovery = row.desktopPhotoSolve && body.action === 'dialogue_answer' && result.assessment && result.assessment.verdict !== 'correct' && !nextQuestion && !progress.stop
      ? current?.closed && !failedDesktopAnswer && !canCorrect ? '点击“再练一道”换题。' : '可补充答案后重新提交，或点击“再练一道”换题。'
      : undefined
    const reply = [result.assessment ? result.assessment.feedback : result.reply, practice.conclusion, recovery].filter(Boolean).join('\n\n')
    const messages: CoachingState['messages'] = [...state.messages, { role: 'user', content: body.message.trim() || '针对这里练一下', requestId: body.requestId }, { role: 'assistant', content: reply, ...(nextQuestion ? { roundId: body.requestId } : {}) }]
    await this.saveCoaching(row, { ...state, ...(body.action === 'navigate' ? { viewPhase: 'practice' as const } : {}), dialoguePending: undefined, version: state.version + 1, dialoguePractice: practice, messages,
      modelMessages: compactModelMessages([...readModelMessages(state, row), ...messages.slice(-2)]),
      learningRequests: [...(state.learningRequests || []), receipt] })
    return this.coaching(userId, id)
  }

  private async rejudgePhotoAnswer(userId: number, id: CoachTarget, row: CoachingContext, state: CoachingState, body: any, fingerprint: string) {
    if (row.target.kind !== 'photo-session' || state.historicalVersion || typeof body.questionId !== 'string' || !body.message.trim()) {
      throw new BadRequestException('当前题卡无法重新判定')
    }
    const practice = state.dialoguePractice
    const round = practice?.rounds.find(item => item.id === body.questionId)
    if (round?.responses.some(response => response.rejudges === body.message)) return this.coaching(userId, id)
    if (state.version !== body.version || state.dialoguePending) throw new ConflictException('学习进度已更新，请同步后继续')
    const original = round && rejudgeableAttempt(round, state)
    if (!practice || !round || !original || original.requestId !== body.message) throw new BadRequestException('找不到这张题卡的待判作答')
    const assessment = await this.coach.rejudgePhotoChoice(round.question, original.answer).catch(error => {
      if (error instanceof WrongQuestionAnalysisUnavailableError) {
        throw new ServiceUnavailableException('暂时无法继续判定。原作答已保留，可以重试、先做下一题或回去看讲解。')
      }
      throw error
    })
    round.responses.push({ ...assessment, answer: original.answer, requestId: body.requestId, rejudges: original.requestId })
    if (assessment.verdict === 'correct' && !state.completion && round === practice.rounds.at(-1)) round.closed = true
    try {
      await this.saveCoaching(row, { ...state, version: state.version + 1,
        learningRequests: [...(state.learningRequests || []), { requestId: body.requestId, fingerprint }] })
    } catch (error) {
      if (!(error instanceof ConflictException)) throw error
      const saved = await this.ownedQuestion(userId, id)
      const target = saved.coachingState?.dialoguePractice?.rounds.find(item => item.id === round.id)
      if (!target?.responses.some(response => response.rejudges === original.requestId)) throw error
    }
    return this.coaching(userId, id)
  }

  private async saveCoaching(row: any, state: CoachingState) {
    if (row.coachingState?.dialoguePending && state.dialoguePending && state.version !== row.coachingState.version) throw new ConflictException('请先处理已保存的练习回答')
    preserveMapContext(row, state)
    const saved = await this.store.compareAndSwap(row.userId, row.target, row.coachingState, state, row.coachingRevision)
    if (row.coachingRevision !== undefined) row.coachingRevision++
    Object.assign(state, saved)
  }
}

function dialogueQuestionForModel(question?: DialogueQuestion) {
  if (!question) return
  const { prompt, diagram, responseMode, options, multiple, questionType, blanks, requireReason } = question
  return { prompt, diagram, responseMode, options, multiple, questionType, blanks, requireReason }
}

function dialoguePracticeForModel(practice?: DialoguePractice) {
  if (!practice) return
  return { ...practice, rounds: practice.rounds.map(round => ({ ...round, question: dialogueQuestionForModel(round.question) })) }
}

function hasExplicitObjectiveReason(responseMode: DialogueQuestion['responseMode'], prompt: string) {
  return (responseMode === 'choice' || responseMode === 'judgment') && objectiveStemRequiresReason(prompt)
}

function isEditableDesktopPhotoSession(row: CoachingContext, state: CoachingState & { historicalVersion?: boolean }) {
  return row.target.kind === 'photo-session' && row.desktopPhotoSolve === true && !state.historicalVersion && !state.completion
}

function canCorrectCurrentDesktopPhotoRound(row: CoachingContext, state: CoachingState): boolean {
  const practice = state.dialoguePractice
  const current = practice?.rounds.at(-1)
  if (!isEditableDesktopPhotoSession(row, state) || practice?.status !== 'active' || !current) return false
  return !current.responses.some(response => response.verdict === 'correct')
    && current.responses.some(response => response.verdict === 'incorrect' && hasDialogueAnswerReceipt(state, current.id, response))
}

function dialogueReceipt({ requestId, fingerprint, acceptedAt }: LearningReceipt): LearningReceipt {
  return { requestId, fingerprint, ...(acceptedAt ? { acceptedAt } : {}) }
}

// The acceptance time belongs to the original command, not to model context or a later evaluation.
function answerTime(state: CoachingState, roundId: string, response: { requestId: string; answer: string }): { acceptedAt?: string } {
  const matches = state.learningRequests?.filter(item => item.requestId === response.requestId)
  const acceptedAt = matches?.length === 1 ? matches[0].acceptedAt : undefined
  return acceptedAt && hasDialogueAnswerReceipt(state, roundId, response) ? { acceptedAt } : {}
}

function practiceWithAnswerTimes(state: CoachingState) {
  const practice = publicDialoguePractice(state.dialoguePractice)
  if (!practice) return
  return { ...practice, rounds: practice.rounds.map(round => ({ ...round,
    responses: round.responses.map(response => ({ ...response, ...answerTime(state, round.id, response) })),
  })) }
}

function hasDialogueAnswerReceipt(state: CoachingState, roundId: string, response: { requestId: string; answer: string }): boolean {
  const receipt = state.learningRequests?.find(item => item.requestId === response.requestId)
  if (!receipt) return false
  try {
    const fields = JSON.parse(receipt.fingerprint)
    return fields[1] === 'dialogue_answer' && fields[2] === response.answer.trim() && fields[4] === roundId
  } catch { return false }
}

function rejudgeableAttempt(round: DialoguePractice['rounds'][number], state: CoachingState) {
  const response = round.responses.at(-1)
  return !state.historicalVersion && response?.verdict === 'unclear' && !response.rejudges
    && !!response.requestId && canRejudgePhotoChoice(round.question, response.answer) ? response : undefined
}

/** Only an explicit, durable answer receipt can satisfy this page's exit condition. */
export function canCompleteCoaching(state: CoachingState): boolean {
  return !!state.dialoguePractice?.rounds.some(round => round.responses.some(response => {
    if (response.verdict !== 'correct') return false
    if (!response.rejudges) return hasDialogueAnswerReceipt(state, round.id, response)
    const original = round.responses.find(item => item.requestId === response.rejudges)
    return original?.verdict === 'unclear' && original.answer === response.answer && hasDialogueAnswerReceipt(state, round.id, original)
  }))
}
export function readCoaching(value: any): CoachingState {
  if (!value) return newCoaching()
  if (!Number.isSafeInteger(value.version) || !['guide', 'explain', 'practice', 'review'].includes(value.phase) || !Array.isArray(value.messages) || value.messages.some((message: any) => !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) throw new BadRequestException('学习记录格式不完整，请联系老师')
  if (value.modelMessages !== undefined && (!Array.isArray(value.modelMessages) || value.modelMessages.some((message: any) => !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string'))) throw new BadRequestException('学习记录格式不完整，请联系老师')
  const state = structuredClone(value)
  if (state.learningMap?.content) state.learningMap.content = learningDisplayText(state.learningMap.content)
  if (state.learningMap) state.learningMap.steps = readLearningMapSteps(state.learningMap.steps)
  return state
}

export function uploadedQuestionContext(card: Pick<UploadedWrongQuestionCard, 'title' | 'type' | 'options' | 'userAnswer' | 'correctAnswer' | 'analysis' | 'knowledgePoints' | 'stepHints' | 'pitfalls' | 'remediation'> & { originalVerdict?: 'correct' | 'pending' }): CoachingModelMessage {
  return { role: 'user', content: JSON.stringify({ title: card.title, type: card.type, options: card.options, originalAnswer: card.userAnswer, correctAnswer: card.correctAnswer, analysis: card.analysis, knowledgePoints: card.knowledgePoints, stepHints: card.stepHints, pitfalls: card.pitfalls, remediation: card.remediation, ...(card.originalVerdict ? { originalVerdict: card.originalVerdict, studyIntent: '主动收藏复习，不视为答错' } : {}) }) }
}
// Match only the exact old generated template; keep genuine saved AI explanations.
export function isLegacyHintMap(row: any, state: CoachingState): boolean {
  return !!state.learningMap && state.learningMap.content === savedUploadedLearningMap(row)
}
export function savedUploadedLearningMap(row: any): string | null {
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
export function readModelMessages(state: CoachingState, row: any): CoachingModelMessage[] {
  const card = row.uploadCoachCard as Partial<UploadedWrongQuestionCard> | null
  const source = card ? uploadedQuestionContext({ title: row.question.title, type: row.question.type, options: row.question.options, userAnswer: row.userAnswer, correctAnswer: row.correctAnswer, analysis: row.question.analysis || '', knowledgePoints: card.knowledgePoints || [], stepHints: card.stepHints || [], pitfalls: card.pitfalls || [], remediation: card.remediation || '', ...((card as any).originalVerdict ? { originalVerdict: (card as any).originalVerdict } : {}) }) : { role: 'user' as const, content: JSON.stringify({ title: row.question.title, options: row.question.options, correctAnswer: row.correctAnswer }) }
  if (Array.isArray(state.modelMessages) && state.modelMessages.length) {
    const messages = state.modelMessages.map(item => ({ role: item.role, content: item.content }))
    if (!row.photoStudyOrigin && row.target.kind !== 'photo-session') return messages
    // Only the controlled first original-question context is replaced; learner dialogue stays intact.
    return [source, ...messages.slice(1).filter(item => !isStalePhotoMap(row, state) || item.role !== 'assistant' || learningDisplayText(item.content) !== learningDisplayText(state.learningMap!.content))]
  }
  return state.learningMap?.content && !isStalePhotoMap(row, state) ? [source, { role: 'assistant', content: state.learningMap.content }] : [source]
}

function desktopExplanation(row: CoachingContext) {
  if (row.desktopPhotoSolve && row.target.kind === 'photo-session') return { title: row.question.title, originalAnswer: row.userAnswer }
}

function checkedPhotoMileageMap(row: CoachingContext): string | undefined {
  if (row.desktopPhotoSolve && row.target.kind === 'photo-session') return solvePhotoMileageLearningMap(row.question.title)
}

function photoMapSourceCheck(row: CoachingContext) {
  if (!row.desktopPhotoSolve || row.target.kind !== 'photo-session' || !row.hasSourceImage) return
  const { subject, title, options } = row.question
  if (subject?.name === '英语' && !row.correctAnswer.trim() && options.length) {
    // An explicit reference to the passage also governs vocabulary questions about that text.
    if (/\b(?:the|this|that|above|following|given)\s+text\b/i.test(title)) return 'passage'
    if (/_{2,}/.test(title) || /\b(?:tense|past (?:form|participle)|plural|singular|synonym|antonym|spelling|grammar|pronoun|pronunciation|meaning of)\b|\bwhat does .+ mean\s*[?？]|时态|词义|语法|发音/i.test(title)
      || !/\b(?:what|where|when|why|who|whose|which|how)\b[^?？]*[?？]/i.test(title)) return
    // A wh-word alone does not distinguish a reading exercise from a standalone language question.
    const context = title.replace(/^.*?\b(?:what|where|when|why|who|whose|which|how)\b/i, '')
    if (/\b(?:passage|paragraph|article|story|writer|author|according to)\b|阅读(?:短文|理解|材料)/i.test(title)
      || /\b[A-Z][a-z]+\b|['’]s\b/.test(context)
      || /\b(?:he|she|they|his|her|their|him|them)\b|\b(?:do|does|did) the\b|\bthe [a-z ]+ (?:in|on|of|at|from|near) the\b/i.test(context)) return 'passage'
  }
  if (subject?.name === '数学' && /阴影/.test(title) && /周长|面积/.test(title)) return 'shaded-geometry'
}

function mapContext(row: CoachingContext): string {
  const sourceCheck = photoMapSourceCheck(row)
  if (sourceCheck) return JSON.stringify({ sourceCheck, title: row.question.title, options: row.question.options.map(({ label, content }) => [label, content]), answer: row.correctAnswer, analysis: row.question.analysis || '' })
  const checkedMap = checkedPhotoMileageMap(row)
  return JSON.stringify(checkedMap ? { checkedMap } : [row.correctAnswer, row.question.analysis || ''])
}
function recordedMapContext(state: CoachingState): string {
  if (state.learningMapContext) return state.learningMapContext
  try {
    const source = JSON.parse(state.modelMessages?.[0]?.content || '')
    if (typeof source.correctAnswer === 'string') return JSON.stringify([source.correctAnswer, source.analysis || ''])
  } catch { /* Older maps without an identifiable original context must be refreshed. */ }
  return 'unverified'
}
/** Adding a missing reference explanation must not discard a map made for the same checked answer. */
export function preservePhotoMapAfterReferenceEnrichment(state: CoachingState, previous: UploadedWrongQuestionCard, current: UploadedWrongQuestionCard): CoachingState | null {
  if (!state?.learningMap?.content?.trim() || previous.analysis?.trim() || recordedMapContext(state) !== JSON.stringify([previous.correctAnswer, previous.analysis || ''])) return null
  let sameAnswer = previous.correctAnswer === current.correctAnswer
  if (!sameAnswer && previous.type === current.type && ['choice', 'single_choice', 'multiple_choice'].includes(previous.type)) {
    const labels = (answer: string) => answer.toUpperCase().split(/[,，、\s]+/).filter(Boolean).sort()
    const oldLabels = labels(previous.correctAnswer), nextLabels = labels(current.correctAnswer)
    sameAnswer = oldLabels.length > 0 && new Set(oldLabels).size === oldLabels.length && oldLabels.every(label => previous.options.some(option => option.label.toUpperCase() === label)) && JSON.stringify(oldLabels) === JSON.stringify(nextLabels)
  }
  return sameAnswer ? { ...state, learningMapContext: JSON.stringify([current.correctAnswer, current.analysis || '']) } : null
}
function requirePhotoReadingMaterial(row: CoachingContext) {
  if (row.photoMissingReadingMaterial) throw new ConflictException('请补拍本题的阅读原文。当前无法核对原作答。')
}

function isStalePhotoMap(row: CoachingContext, state: CoachingState & { historicalVersion?: boolean }): boolean {
  if (!state.learningMap || (!row.photoStudyOrigin && row.target.kind !== 'photo-session')) return false
  if (row.photoMissingReadingMaterial) return true
  const recorded = recordedMapContext(state)
  // A read-only revision cannot regenerate a map. Keep its original reference context readable.
  if (state.historicalVersion && row.desktopPhotoSolve && recorded === JSON.stringify([row.correctAnswer, row.question.analysis || ''])) return false
  return recorded !== mapContext(row)
}
function preserveMapContext(row: any, next: CoachingState) {
  if ((row.photoStudyOrigin || row.target.kind === 'photo-session') && next.learningMap && !next.learningMapContext) next.learningMapContext = recordedMapContext(row.coachingState || next)
}
function nextLearningMap(row: any, state: CoachingState, content: string): CoachingState {
  return { ...state, version: state.version + 1, modelMessages: appendModelMessages(state, row, content), learningMap: { content, recordedAt: new Date().toISOString() },
    ...((row.photoStudyOrigin || row.target.kind === 'photo-session') ? { learningMapContext: mapContext(row),
      ...(isStalePhotoMap(row, state) ? { learningMapHistory: [...(state.learningMapHistory || []), state.learningMap!] } : {}),
    } : {}),
  }
}
export function appendModelMessages(state: CoachingState, row: any, map: string) {
  const messages = readModelMessages(state, row).filter(message => !isLegacyHintMap(row, state) || message.role !== 'assistant' || message.content !== state.learningMap?.content)
  return compactModelMessages([...messages, { role: 'assistant', content: map }])
}
export function compactModelMessages(messages: CoachingModelMessage[]) { return messages.length <= 32 ? messages : [...messages.slice(0, 2), ...messages.slice(-30)] }

function learningCommand(body: any) { if (!body || !Number.isSafeInteger(body.version) || body.version < 0 || typeof body.requestId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(body.requestId)) throw new BadRequestException('学习请求格式不正确') }
