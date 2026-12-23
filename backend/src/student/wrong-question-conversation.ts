import type { WrongQuestionLatency } from './wrong-question-latency'
import { prepareIllustration } from './coach-illustration'
import type { IllustrationChoice } from '../learning-core/coach-agent/coach-illustration-tool'
import { agentComponentRoutes } from '../rag/coach-component.prompt'
import { sameCoachAgentBinding } from '../learning-core/coach-agent/coach-agent-capability'
import { extractMathDiagrams } from '../learning-core/coach-agent/diagram/mathDiagram'
import { requestsCoachHint } from './wrong-question-coach-instructions'
import { coachReplyVersion, coachUiSubmissionAnswers, isCoachUiVersion } from '../learning-core/public/v1/coach-agent-ui'
import { applyAgentSubmission, coachAgentCardContext, coachAgentHistory, coachAgentJson, coachAgentText, createAgentPresentation, newCoachAgentState, publicCoachAgentUi, readAgentSubmission, readCoachAgentState, submissionFingerprint, type CoachAgentState } from './coach-agent-state'
import type { CoachAgentUi, CoachAgentUiUpdate, CoachUiInput, CoachUiSubmission } from '../learning-core/public/v1/coach-agent-ui'
import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import type { StudentWrongQuestionAiAnalysisService } from './student-wrong-question-ai-analysis.service'
import { saveUploadedCoaching } from '../learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { photoCandidateCoachingImage } from './photo-study/photo-candidate-source'
import { taskFromMessage, readCoachAnswer, validateCoachAnswer, type CoachTask } from './wrong-question-card-protocol'
import { isRepeatedDialogueQuestion, type DialogueAssessment, type ObjectivePracticeVerification } from './wrong-question-dialogue-practice'
import { gradeObjectivePractice, objectiveDialogueQuestion, objectivePracticeType, objectiveStemRequiresReason, savedObjectivePracticeAnswer } from './objective-practice-grading'

export type ConversationStage = 'guide' | 'explain' | 'practice' | 'review'
export type ConversationMessage = { id: string; role: 'user' | 'assistant'; content: string; stage: ConversationStage; status: 'complete' | 'streaming' | 'stopped' | 'failed'; replyTo?: string; requestId?: string; imageId?: number; updatedAt: number; agentState?: CoachAgentState; agentUi?: CoachAgentUi; agentSubmission?: CoachUiSubmission; objectiveVerification?: ObjectivePracticeVerification }
export type WrongQuestionConversation = {
  sessionId: string; stage: ConversationStage; messages: ConversationMessage[]; drafts: Partial<Record<ConversationStage, string>>
  completion?: { requestId: string; completedAt: string }
  controls: Array<{ requestId: string; fingerprint: string }>; revision: number
  practiceSubmissions?: Array<DialogueAssessment & { requestId: string; questionId: string; questionMessageId: string; questionType: CoachTask['type']; answer: string }>
  collection: { status: 'pending' | 'running' | 'complete' | 'failed'; dueAt: number; through: number; attempts: number; summary?: string; items?: any[]; transcripts?: Record<string, string>; sourceText?: string; token?: string }
}
export type PublicWrongQuestionConversation = Omit<WrongQuestionConversation, 'completion' | 'messages'> & {
  completion?: { completedAt: string }; canComplete?: boolean; messages: Array<Omit<ConversationMessage, 'agentState' | 'objectiveVerification'>>
}
export type ConversationStream = { componentVersion?: string; onDelta: (content: string) => void; onAccepted?: (value: PublicWrongQuestionConversation) => void; onAgentUi?: (value: CoachAgentUi, updates?: CoachAgentUiUpdate[]) => void; signal: AbortSignal; observation?: WrongQuestionLatency }
const stages = ['guide', 'explain', 'practice', 'review']
const idleMs = 5 * 60_000
const practiceCardMarker = '[AI_COACH_QUESTION]'
const practiceCardEnd = '[/AI_COACH_QUESTION]'
const practiceCardUnavailable = '这道练习暂时无法可靠核对。你可以继续讨论或换一道练习。'

function conversationHintRequested(current: ConversationMessage) {
  return current.agentSubmission
    ? coachUiSubmissionAnswers(current.agentSubmission).some(answer => requestsCoachHint(current.stage, answer.notes || ''))
    : requestsCoachHint(current.stage, current.content)
}

function isExplicitPracticeReplacement(message: string) {
  const command = message.trim().replace(/[。.!！?？]+$/, '')
  return command === '换一道' || command === '请围绕同一知识目标换一道练习'
}

function hasSeparateCardMaterial(message: Pick<ConversationMessage, 'agentState' | 'agentUi'>, content: string) {
  return !!(message.agentState?.ui?.presentations?.length || message.agentUi?.presentations?.length) || /!\[|<(?:img|svg)\b|(?:`{3,}|~{3,})[ \t]*(?:geometry(?:-dsl)?|geom|math-diagram)\b/i.test(content)
}

function visibleWhileStreaming(stage: ConversationStage, content: string) {
  if (stage !== 'practice') return content
  const start = content.indexOf(practiceCardMarker)
  if (start >= 0) return content.slice(0, start)
  // The opener may cross any token boundary. Keep it private until the complete card can be verified.
  for (let length = practiceCardMarker.length - 1; length > 0; length--) {
    if (content.endsWith(practiceCardMarker.slice(0, length))) return content.slice(0, -length)
  }
  return content
}

// A hint is one short question. A partial sentence can still turn into an equation
// or an answer, so neither transport may publish it before this check.
function practiceHintText(raw: string, finished: boolean, prior = '') {
  const text = visibleWhileStreaming('practice', raw).trim()
  if (!text) return ''
  // An interrupted Agent can resume a neutral opening, never a partial calculation.
  const opening = /^(?:请|先|不妨)?(?:看看?|观察|想想|留意)(?:一下)?$/
  const prefix = opening.test(prior) ? prior : ''
  if (!finished) return opening.test(text) ? text : prefix
  const first = text.match(/^[^？?]*[？?]/u)?.[0] || ''
  // Remove only an explicitly introduced equation. Dropping arbitrary clauses can
  // turn “答案是：7，对吗？” into an apparently independent question about 7.
  const equation = /^(?:请|先)?(?:观察|看看?)(?:原)?(?:方程|等式)[\dA-Za-z $\\()+\-−×÷*/^]{1,64}[=＝][\dA-Za-z $\\()+\-−×÷*/^]{1,64}[：:]\s*/u
  let question = first.replace(equation, '').replace(/\$\s*([a-zA-Z])\s*\$|\\\(\s*([a-zA-Z])\s*\\\)/g, '$1$2').trim()
  if (!question.startsWith(prefix)) question = prefix + question
  // Accept a short observation question as a whole, not a candidate value or a
  // sequence of instructions followed by a request for confirmation.
  const plain = /^[\p{Script=Han}a-zA-Z \t，,、“”‘’（）()]{1,39}[？?]$/u.test(question)
  const compact = question.replace(/\s+/gu, '')
  const observation = /哪|什么|谁|几|多少|怎|如何|为何|是否|能否|有无|有没有|注意到|看出|找出|找到|发现/u.test(compact)
  const disclosure = /\b[A-H]\b|(?:选(?:择|项)?|填)[a-h]\b|代入|解得|答案[是为选]|(?:结论|结果|正确选项|方程的?解)[是为]|(?:加上?|减去?|乘以?|除以?|等于|得到|为|是)(?:正|负)?[零一二两三四五六七八九十百千万]/u
  // A question can also assert a candidate ("七就是方程的解吗？").
  const candidate = /(?<!哪)[零一二两三四五六七八九十百千万](?:个?选项|项)?(?:就|才|正|应)?(?:是|为|正确|对了|成立)/u
  // Even without numbers, a question can supply an operation as a premise.
  const computed = /(?:乘(?!客|车|坐|法|号|船|机|方)|除以|加上|减去|相乘|相除)[^，,？?]{0,12}后(?:[，,]|得到|得出|的)/u
  return plain && observation && !disclosure.test(compact) && !candidate.test(compact) && !computed.test(compact)
    ? question : prefix + '题目中哪个已知条件能帮助你确定下一步？'
}

function textObjectiveCard(task: CoachTask, content: string, material: Pick<ConversationMessage, 'agentState' | 'agentUi'> = {}) {
  if (hasSeparateCardMaterial(material, content) || extractMathDiagrams(content.split(practiceCardMarker, 1)[0]).diagrams.length) return
  return objectiveDialogueQuestion(task)
}

function withPracticeCard(prefix: string, task: CoachTask) {
  return prefix + practiceCardMarker + JSON.stringify(task) + practiceCardEnd
}

function practiceCardWithExplicitReason(content: string) {
  const task = taskFromMessage(content)
  if (!task || task.type === 'open' || task.type === 'fill_blank' || task.requireReason || !objectiveStemRequiresReason(task.stem)) return { task, content }
  const corrected = { ...task, requireReason: true }
  return { task: corrected, content: withPracticeCard(content.slice(0, content.indexOf(practiceCardMarker)), corrected) }
}

function repeatedPracticeTextCard(messages: ConversationMessage[], reply: ConversationMessage, content: string) {
  if (hasSeparateCardMaterial(reply, content)) return false
  const candidate = practiceCardWithExplicitReason(content).task
  if (!candidate) return false
  for (let index = messages.indexOf(reply) - 1; index >= 0; index--) {
    const message = messages[index]
    if (message.role !== 'assistant' || message.stage !== 'practice' || message.status !== 'complete') continue
    // Tool presentations and accompanying images can supply different problem conditions.
    if (hasSeparateCardMaterial(message, message.content)) return false
    const current = practiceCardWithExplicitReason(message.content).task
    if (!current) continue
    if (current.type !== candidate.type) return false
    const requirements = (task: CoachTask) => task.type === 'open' ? [] : [
      !!task.requireReason, task.blanks?.map(blank => [blank.label, blank.placeholder]),
    ]
    if (JSON.stringify(requirements(current)) !== JSON.stringify(requirements(candidate))) return false
    const comparable = (task: CoachTask) => ({
      prompt: task.stem,
      responseMode: task.type === 'single_choice' || task.type === 'multiple_choice' ? 'choice' as const : 'open' as const,
      options: 'options' in task ? task.options?.map(option => ({ label: option.label, content: option.text })) : undefined,
    })
    if (!isRepeatedDialogueQuestion(comparable(candidate), comparable(current))) return false
    return ![content, message.content].some(value => extractMathDiagrams(value.split('[AI_COACH_QUESTION]', 1)[0]).diagrams.length)
  }
  return false
}

function requestsOriginalDiagram(message: string) {
  const sourceRequest = message.replace(/(?:节点)?流程(?:示意)?图|步骤(?:示意)?图|节点(?:示意)?图/g, '')
  return /(?:画|绘|作|补).{0,16}(?:图|示意|几何)|(?:图|示意图|几何图).{0,16}(?:画|绘|作|补)|(?:出|生成).{0,16}(?:带图|图形|几何图)/.test(sourceRequest)
}

function isCollectedPhotoOrigin(candidate: { id: string; status: string; batch: { mode: string; contractVersion: number } }, sourceContextRef?: string | null) {
  if (candidate.status === 'collected') return true
  // A mobile explanation read used to reset the candidate status after it was collected.
  return candidate.status === 'ready' && sourceContextRef === `photo-study:${candidate.id}`
    && candidate.batch.mode === 'solve' && candidate.batch.contractVersion === 2
}

/** Private implementation of the existing uploaded wrong-question service, not a second learning owner. */
export class WrongQuestionConversationSession {
  constructor(private readonly prisma: PrismaClient, private readonly coach: StudentWrongQuestionAiAnalysisService) {}

  private async owned(userId: number, id: number) {
    const row = await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, include: { question: { include: { options: true } } } })
    if (!row) throw new NotFoundException('错题不存在')
    const photo = await this.prisma.photoStudyCandidate?.findFirst({
      where: { wrongQuestionId: id, batch: { userId }, wrongQuestion: { userId } },
      select: { id: true, status: true, session: { select: { id: true } }, batch: { select: { mode: true, contractVersion: true } } },
    })
    if (photo && (photo.session || !isCollectedPhotoOrigin(photo, row.sourceContextRef))) throw new ConflictException('此题使用拍题四步辅导，请返回当前学习会话')
    return { ...row, photoStudyOrigin: !!photo }
  }

  async requireTarget(userId: number, id: number) { await this.owned(userId, id) }

  private async source(userId: number, id: number, photo: boolean) {
    if (!photo) return this.prisma.studentWrongQuestionSourceImage.findFirst({ where: { wrongQuestionId: id } })
    const candidate = await this.prisma.photoStudyCandidate.findFirst({
      where: { wrongQuestionId: id, session: null, batch: { userId }, wrongQuestion: { userId } },
      include: { batch: { include: { pages: true } }, wrongQuestion: { select: { sourceContextRef: true } } },
    })
    if (!candidate || !isCollectedPhotoOrigin(candidate, candidate.wrongQuestion?.sourceContextRef)) throw new NotFoundException('原题图片不存在')
    return photoCandidateCoachingImage(candidate, candidate.batch.pages)
  }

  private initial(row: any): WrongQuestionConversation {
    return { sessionId: `wrong-question:${row.id}`, stage: row.coachingState?.viewPhase || row.coachingState?.phase || 'guide', messages: [], drafts: {}, controls: [], revision: 0,
      collection: { status: 'complete', dueAt: 0, through: 0, attempts: 0 } }
  }

  // Every writer reloads and merges. A late stream can only update its own still-active message.
  private async change(userId: number, id: number, edit: (state: WrongQuestionConversation) => void | 'replay', signal?: AbortSignal) {
    for (let retry = 0; retry < 8; retry++) {
      const row = await this.owned(userId, id)
      const current: WrongQuestionConversation = (row.coachingState as any)?.conversation || this.initial(row)
      const state = structuredClone(current)
      // An exact retry already has a receipt. Do not compete with the original writer.
      if (edit(state) === 'replay') return current
      state.revision++
      const next = { version: 0, phase: 'guide', messages: [], ...(row.coachingState as any || {}), conversation: state }
      signal?.throwIfAborted()
      const saved = await saveUploadedCoaching(this.prisma, { id, userId }, { expected: row.coachingState, next })
      if (saved.count) return state
    }
    throw new ConflictException('记录正在同步，请重试；已经保存的内容不会丢失')
  }

  async read(userId: number, id: number) {
    const row = await this.owned(userId, id)
    let state: WrongQuestionConversation = (row.coachingState as any)?.conversation || this.initial(row)
    if (state.messages.some(m => m.status === 'streaming' && Date.now() - m.updatedAt > 110_000)) {
      state = await this.change(userId, id, s => { for (const m of s.messages) if (m.status === 'streaming' && Date.now() - m.updatedAt > 110_000) { m.status = 'failed'; if (m.agentState) m.agentState.status = 'failed' } })
    }
    return this.publicState(state)
  }

  /** Persistent due marker lives in the same transaction as the transcript. Multiple pumps use CAS leases. */
  async collectDue() {
    const rows = await this.prisma.wrongQuestion.findMany({ where: { AND: [
      { coachingState: { path: ['conversation', 'collection', 'dueAt'], lte: Date.now() } },
      { OR: ['pending', 'running'].map(status => ({ coachingState: { path: ['conversation', 'collection', 'status'], equals: status } })) },
    ] }, select: { id: true, userId: true }, orderBy: { id: 'asc' }, take: 20 })
    for (const row of rows) await this.collect(row.userId, row.id)
  }

  private async collect(userId: number, id: number) {
    const token = randomUUID()
    let claimed = false, from = 0, through = 0
    const state = await this.change(userId, id, s => {
      claimed = false
      const job = s.collection
      if (!['pending', 'running'].includes(job.status) || job.dueAt > Date.now()) return
      if (s.messages.some(m => m.status === 'streaming' && Date.now() - m.updatedAt < 110_000)) { job.dueAt = Date.now() + idleMs; return }
      for (const m of s.messages) if (m.status === 'streaming') { m.status = 'failed'; if (m.agentState) m.agentState.status = 'failed' }
      if (job.attempts >= 3) { job.status = 'failed'; return }
      from = job.through
      through = Math.min(s.messages.length, from + 40)
      if (through === from) { job.status = 'complete'; return }
      claimed = true
      job.status = 'running'; job.token = token; job.attempts++; job.dueAt = Date.now() + 120_000
    })
    if (!claimed) return
    let timeout: ReturnType<typeof setTimeout> | undefined
    const cancellation = new AbortController()
    try {
      const result = await Promise.race([
        this.extractCollection(userId, id, state, from, through, token, cancellation.signal),
        new Promise<never>((_, reject) => { timeout = setTimeout(() => { cancellation.abort(); reject(new Error('collection_timeout')) }, 90_000) }),
      ])
      await this.change(userId, id, s => {
        if (s.collection.token !== token || s.collection.status !== 'running') return
        const items = new Map((s.collection.items || []).map(item => [item.id, item]))
        for (const item of result.items) {
          const key = `${s.sessionId}:${item.questionMessageId}:${item.answerMessageId}`
          items.set(key, { ...item, id: key, wrongQuestionId: id, sessionId: s.sessionId, status: 'unverified' })
        }
        s.collection = { status: s.messages.length > through ? 'pending' : 'complete', through, attempts: 0, dueAt: Date.now() + idleMs, summary: result.summary, items: [...items.values()], transcripts: result.transcripts, sourceText: result.sourceText }
      })
    } catch {
      await this.change(userId, id, s => {
        if (s.collection.token !== token || s.collection.status !== 'running') return
        s.collection.status = s.collection.attempts >= 3 ? 'failed' : 'pending'
        s.collection.dueAt = Date.now() + 60_000 * s.collection.attempts
      })
    } finally { cancellation.abort(); if (timeout) clearTimeout(timeout) }
  }

  private async extractCollection(userId: number, id: number, state: WrongQuestionConversation, from: number, through: number, token: string, signal: AbortSignal) {
    const row = await this.owned(userId, id)
    const transcripts = { ...(state.collection.transcripts || {}) }
    const checkpoint = async (sourceText?: string) => {
      signal.throwIfAborted()
      await this.change(userId, id, s => {
        if (s.collection.token !== token || s.collection.status !== 'running') throw new Error('collection_lease_lost')
        s.collection.transcripts = { ...transcripts }; if (sourceText) s.collection.sourceText = sourceText
        s.collection.attempts = 0
      })
    }
    let sourceText = state.collection.sourceText || row.question.title
    if (!state.collection.sourceText) {
      const image = await this.source(userId, id, row.photoStudyOrigin)
      if (image) {
        signal.throwIfAborted()
        const result = await this.coach.readCoachingImage({ mimeType: image.mimeType, data: image.data }, { kind: 'source', message: '转录原题的完整文字、选项和可辨认的图形条件；无法辨认时明确指出，不补造条件。' }, row.photoStudyOrigin)
        sourceText = result.transcription
        await checkpoint(sourceText)
      }
    }
    const selected = state.messages.slice(Math.max(0, from - 20), through)
      .map(({ agentState, agentUi: _ui, objectiveVerification: _verification, ...message }) => ({ ...structuredClone(message), content: coachAgentText(message.content, agentState) }))
    for (const message of selected) if (message.imageId) {
      if (!transcripts[message.id]) {
        const image = await this.prisma.wrongQuestionCoachingImage.findFirst({ where: { id: message.imageId, wrongQuestionId: id } })
        if (!image) throw new Error('missing_image_evidence')
        signal.throwIfAborted()
        const result = await this.coach.readCoachingImage({ mimeType: image.mimeType, data: image.data }, { message: '转录学生解题图片中的原始作答。无法辨认时明确说明，不替学生补全答案。' }, row.photoStudyOrigin)
        transcripts[message.id] = result.transcription
        await checkpoint()
      }
      message.content += '\n图片转录（待核对）：' + transcripts[message.id]
    }
    const sourceMessages = [{ id: `source:${id}`, role: 'assistant', content: sourceText, status: 'complete' }, ...(row.userAnswer ? [{ id: `source-answer:${id}`, role: 'user', content: row.userAnswer, status: 'complete' }] : [])]
    const coveredMessageIds = [...(from === 0 ? sourceMessages.map(m => m.id) : []), ...state.messages.slice(from, through).map(m => m.id)]
    signal.throwIfAborted()
    const result = await this.coach.collectWrongQuestionConversation({ sessionId: state.sessionId, wrongQuestionId: id, previousSummary: state.collection.summary || '', messages: [...sourceMessages, ...selected], coveredMessageIds }, row.photoStudyOrigin)
    return { ...result, sourceText, transcripts }
  }

  private publicState(state: WrongQuestionConversation) {
    // Job tokens and internal control receipts never leave the backend.
    const { token: _token, transcripts: _transcripts, ...collection } = state.collection
    return { ...state, messages: state.messages.map(({ agentState, objectiveVerification: _objectiveVerification, ...message }) => {
      const agentUi = publicCoachAgentUi(agentState) || message.agentUi
      // Agent presentations refer to offsets in the original assistant text.
      const normalize = message.role === 'assistant' && message.stage === 'practice' && message.status === 'complete' && !agentUi?.presentations?.length
      return { ...message, ...(normalize ? { content: practiceCardWithExplicitReason(message.content).content } : {}), ...(agentUi ? { agentUi } : {}) }
    }), completion: state.completion ? { completedAt: state.completion.completedAt } : undefined, controls: [], collection, canComplete: !!state.practiceSubmissions?.some(item => item.verdict === 'correct') }
  }

  private async finalizePracticeCard(content: string, task: CoachTask, photoStudyOrigin: boolean, signal: AbortSignal,
    regenerate: () => AsyncIterable<string>, observation?: WrongQuestionLatency) {
    const prefix = content.slice(0, content.indexOf(practiceCardMarker))
    const checked = await this.coach.verifyConversationObjectiveCard(task, photoStudyOrigin, signal, observation?.context)
    if (checked) return { content: withPracticeCard(prefix, task), objectiveVerification: checked }

    const iterator = regenerate()[Symbol.asyncIterator]()
    let replacement = ''
    try {
      while (true) {
        const next = await nextOrAbort(iterator, signal)
        if (next.done) break
        replacement += next.value
      }
    } finally { void iterator.return?.().catch(() => undefined) }
    const alternative = taskFromMessage(replacement)
    if (alternative?.type === task.type && textObjectiveCard(alternative, replacement)) {
      const verified = await this.coach.verifyConversationObjectiveCard(alternative, photoStudyOrigin, signal, observation?.context)
      if (verified) return { content: withPracticeCard(prefix, alternative), objectiveVerification: verified }
    }
    return { content: prefix + (prefix && !/\s$/.test(prefix) ? '\n\n' : '') + practiceCardUnavailable }
  }

  async action(userId: number, id: number, body: any, stream?: ConversationStream) {
    if (!body || typeof body.requestId !== 'string' || !/^[-a-zA-Z0-9]{8,80}$/.test(body.requestId) || !stages.includes(body.stage) || typeof body.message !== 'string' || body.message.length > 4000) throw new BadRequestException('学习请求格式不正确')
    if (['conversation_stage', 'conversation_stop', 'conversation_end', 'conversation_collect', 'conversation_complete'].includes(body.action)) {
      await this.change(userId, id, s => {
        const fingerprint = JSON.stringify([body.action, body.stage, body.targetStage || null, body.message])
        const old = s.controls.find(item => item.requestId === body.requestId)
        if (old) {
          if (old.fingerprint !== fingerprint) throw new ConflictException('同一请求的内容不能改变')
          return 'replay'
        }
        if (body.action === 'conversation_collect') { s.collection.status = 'pending'; s.collection.attempts = 0; s.collection.dueAt = Date.now() }
        else {
          // Stage is the stage the command was issued from; do not redirect stale tabs.
          if (s.stage !== body.stage) throw new ConflictException('学习步骤已在其他页面更新，请同步后继续')
          if (body.action === 'conversation_complete') {
            const submissions = (s as WrongQuestionConversation & { practiceSubmissions?: Array<{ verdict: string }> }).practiceSubmissions
            if (!['practice', 'review'].includes(s.stage) || !submissions?.some(item => item.verdict === 'correct')) throw new BadRequestException('先完成并答对一道变式题')
            if (s.messages.some(message => message.status === 'streaming')) throw new ConflictException('请先等待当前回答保存完成')
            s.completion ||= { requestId: body.requestId, completedAt: new Date().toISOString() }
          }
          for (const m of s.messages) if (m.status === 'streaming') { m.status = 'stopped'; if (m.agentState) m.agentState.status = 'stopped' }
          s.drafts[s.stage] = body.message
          if (body.action === 'conversation_stage') {
            if (!stages.includes(body.targetStage)) throw new BadRequestException('学习步骤无效')
            s.stage = body.targetStage
          }
          if (s.collection.status !== 'running') s.collection.dueAt = Date.now()
          if (s.collection.status !== 'running' && s.messages.length > s.collection.through) s.collection.status = 'pending'
        }
        s.controls.push({ requestId: body.requestId, fingerprint })
      })
      return
    }
    if (body.agentUiVersion !== undefined && !isCoachUiVersion(body.agentUiVersion) || body.agentSubmission && (!isCoachUiVersion(body.agentUiVersion) || body.agentSubmission.version > body.agentUiVersion)) throw new BadRequestException('互动卡片协议无效')
    if (body.action !== 'conversation_send' || (!body.message.trim() && !body.imageId && !body.agentSubmission)) throw new BadRequestException('请填写消息')
    let agentSubmission = body.agentSubmission ? readAgentSubmission(body.agentSubmission) : undefined
    if (agentSubmission && agentSubmission.requestId !== body.requestId) throw new BadRequestException('互动卡片提交身份不一致')
    const row = await this.owned(userId, id)
    let submission = body.agentSubmission ? undefined : readCoachAnswer(body.message)
    let submittedCard: CoachTask | undefined
    let savedAssessment: DialogueAssessment | undefined
    if (body.imageId !== undefined && (!Number.isSafeInteger(body.imageId) || !await this.prisma.wrongQuestionCoachingImage.findFirst({ where: { id: body.imageId, wrongQuestionId: id } }))) throw new BadRequestException('解题图片不存在')
    let assistantId: string = randomUUID(), runId = assistantId, replay = false, resumed: ConversationMessage | undefined
    const accepted = await this.change(userId, id, s => {
      replay = false
      savedAssessment = undefined
      const user = s.messages.find(m => m.role === 'user' && m.requestId === body.requestId)
      if (!agentSubmission && user?.agentSubmission) agentSubmission = user.agentSubmission
      if (agentSubmission) {
        submission = undefined
        if (user?.agentSubmission && submissionFingerprint(user.agentSubmission) !== submissionFingerprint(agentSubmission)) throw new ConflictException('同一提交标识不能用于不同回答')
        const source = s.messages.find(message => message.agentState?.ui.presentations.some(card => card.id === agentSubmission!.presentationId))
        const sourceState = readCoachAgentState(source?.agentState)
        if (!source || !sourceState) throw new BadRequestException('互动卡片不存在或无权提交')
        const result = applyAgentSubmission(sourceState, agentSubmission)
        source.agentState = sourceState
        body = { ...body, message: result.content }
      }
      if (user && (user.content !== body.message.trim() || user.stage !== body.stage || user.imageId !== body.imageId)) throw new ConflictException('同一请求的内容不能改变')
      if (user) {
        const previous = s.messages.filter(m => m.replyTo === user.id).at(-1)
        if (previous?.status === 'complete' || previous?.status === 'streaming' && Date.now() - previous.updatedAt < 110_000) {
          replay = true
          return 'replay'
        }
        if (agentSubmission && previous) {
          if (s.messages.at(-1)?.id !== previous.id || s.stage !== body.stage) throw new ConflictException('已有后续回复，请保留原记录并继续交流')
          assistantId = previous.id; runId = randomUUID()
          const state = readCoachAgentState(previous.agentState) || newCoachAgentState(runId, body.agentUiVersion || 1)
          state.runId = runId; state.status = 'running'
          // A legacy interrupted turn may contain a raw equation. Sanitize this
          // retry before both the accepted snapshot and Agent continuation use it.
          if (conversationHintRequested(user)) previous.content = practiceHintText(previous.content, false)
          previous.agentState = state; previous.status = 'streaming'; previous.updatedAt = Date.now()
          // The same message will change in place: rebuild derived collection
          // output and revoke any collector lease over its previous content.
          s.collection = { status: 'pending', through: 0, attempts: 0, dueAt: Date.now() + idleMs, transcripts: s.collection.transcripts, sourceText: s.collection.sourceText }
          resumed = structuredClone(previous)
          return
        }
      }
      if (s.stage !== body.stage) throw new ConflictException('步骤已更新，请同步后继续')
      if (submission) {
        const boundSubmission = submission
        const bound = s.messages.find(m => m.id === boundSubmission.questionMessageId && m.role === 'assistant' && m.stage === 'practice' && m.status === 'complete')
        const latestCard = s.messages.filter(m => m.role === 'assistant' && m.stage === 'practice' && m.status === 'complete' && m.content.includes('[AI_COACH_QUESTION]')).at(-1)
        submittedCard = bound && practiceCardWithExplicitReason(bound.content).task
        if (body.stage !== 'practice' || !submittedCard || bound !== latestCard || submittedCard.id !== submission.questionId || submittedCard.type !== submission.questionType) throw new ConflictException('题目已变化，请同步后再提交')
        if (submittedCard.type !== 'open') validateCoachAnswer(submittedCard, submission.answer)
        if (s.practiceSubmissions?.some(item => item.questionMessageId === bound!.id && item.verdict === 'correct')) throw new ConflictException('本题作答已确认，请继续练习或完成本题')
        if (!body.imageId && bound!.objectiveVerification) {
          const question = textObjectiveCard(submittedCard, bound!.content, bound!)
          if (question) {
            const type = objectivePracticeType(question)!
            const checked = savedObjectivePracticeAnswer({ ...question, verifiedObjectiveAnswer: bound!.objectiveVerification }, type)
            if (checked) savedAssessment = gradeObjectivePractice(question, type, submission.answer, checked).assessment
          }
        }
      }
      for (const m of s.messages) if (m.status === 'streaming') {
        if (Date.now() - m.updatedAt < 110_000) throw new ConflictException('教练仍在回复，可以先暂停')
        m.status = 'failed'
        if (m.agentState) m.agentState.status = 'failed'
      }
      const student: ConversationMessage = user || { id: randomUUID(), role: 'user', content: body.message.trim(), stage: s.stage, status: 'complete', requestId: body.requestId, ...(body.imageId ? { imageId: body.imageId } : {}), ...(agentSubmission ? { agentSubmission } : {}), updatedAt: Date.now() }
      if (!user) s.messages.push(student)
      s.messages.push({ id: assistantId, replyTo: student.id, role: 'assistant', content: '', stage: s.stage, status: 'streaming', updatedAt: Date.now(), ...(agentSubmission ? { agentState: newCoachAgentState(runId, body.agentUiVersion || 1) } : {}) })
      s.drafts[s.stage] = ''
      if (s.collection.status !== 'running') s.collection = { ...s.collection, status: 'pending', attempts: 0, dueAt: Date.now() + idleMs }
    })
    const observation = stream?.observation
    observation?.mark('acceptedMs')
    if (replay) { observation?.mark('replayedMs'); if (observation) observation.context.replayed = true }
    stream?.onAccepted?.(this.publicState(accepted))
    if (replay) return
    const currentId = accepted.messages.find(message => message.id === assistantId)?.replyTo
    const current = accepted.messages.find(message => message.id === currentId && message.role === 'user' && message.requestId === body.requestId)!
    // Use the accepted input, never a generated tool label or the later resume notice.
    const hintOnly = !submission && conversationHintRequested(current)
    // Resume messages include an internal continuation request. Respect the
    // original student's display preference across both transport paths.
    const componentVersion = coachReplyVersion(stream?.componentVersion, current.content, !!submission || !!current.agentSubmission)
    const cancellation = new AbortController()
    const abort = () => cancellation.abort()
    stream?.signal.addEventListener('abort', abort, { once: true })
    if (stream?.signal.aborted) abort()
    const deadline = setTimeout(abort, 100_000)
    let content = resumed?.content || '', finished = false, stopped = false, agentWaiting = false
    let hasAgentPresentations = !!resumed?.agentState?.ui.presentations.length
    let illustration: Awaited<ReturnType<typeof prepareIllustration>>
    let choice: IllustrationChoice | undefined
    let assessment: DialogueAssessment | undefined
    let objectiveVerification: ObjectivePracticeVerification | undefined
    try {
      if (submission && submittedCard) {
        const boundAnswer = submission.answer
        assessment = savedAssessment
        if (!assessment) {
          const image = body.imageId ? await this.prisma.wrongQuestionCoachingImage.findFirst({ where: { id: body.imageId, wrongQuestionId: id } }) : undefined
          const judged = await nextOrAbort<DialogueAssessment>({ next: async () => ({ done: false, value: await this.coach.assessConversationCard(submittedCard!, boundAnswer, row.photoStudyOrigin, image ?? undefined) }) }, cancellation.signal)
          if (judged.done || !judged.value) throw new Error('本次作答尚未获得完整核对结果，请重试')
          assessment = judged.value
        }
        cancellation.signal.throwIfAborted()
        content = assessment.feedback
        finished = true
      } else {
      const originalQuestion = {
        wrongQuestionId: id,
        title: row.question.title,
        options: row.question.options.map(({ label, content }) => ({ label, content })),
        studentOriginalAnswer: row.userAnswer?.trim() || null,
        referenceAnswer: row.correctAnswer?.trim() || null,
      }
      const messages: any[] = [{ role: 'user', content: [
        '原题资料：studentOriginalAnswer 是学生当时的作答，referenceAnswer 是已记录的原题参考答案。引用时明确区分两者，即使历史回复曾混淆。',
        '空值表示没有记录，不得用学生原作答填补参考答案。依据原题条件独立推导，再核对参考答案；这些原题资料不用于当前变式判分。',
        JSON.stringify(originalQuestion),
      ].join('\n') }]
      const hasCompleteLearningMap = accepted.messages.some(message => message.role === 'assistant' && message.stage === 'guide' && message.status === 'complete' && message.content.trim()
        && accepted.messages.some(request => request.id === message.replyTo && request.role === 'user' && /学习地图/.test(request.content)))
      const needsSource = !hasCompleteLearningMap || requestsOriginalDiagram(body.message)
      if (needsSource) {
        const source = await this.source(userId, id, row.photoStudyOrigin)
        if (source) messages.push({ role: 'user', content: [{ type: 'text', text: '这是本次学习的原题图片。看不清时请学生补充，不猜测条件。' }, { type: 'image_url', image_url: { url: `data:${source.mimeType};base64,${Buffer.from(source.data).toString('base64')}` } }] })
      }
      // Old records are read-only context. New question/answer pairs have stable message identities.
      const legacy = ((row.coachingState as any)?.messages || []).slice(-12)
      messages.push(...legacy.map((m: any) => ({ role: m.role, content: m.content })))
      const latestLearningMap = [...accepted.messages].reverse().find(message => message.role === 'assistant' && message.stage === 'guide' && message.status === 'complete' && message.content.trim()
        && accepted.messages.some(request => request.id === message.replyTo && request.role === 'user' && /学习地图/.test(request.content)))
      const recentHistory = new Set(accepted.messages.slice(-14).map(message => message.id))
      if (latestLearningMap) recentHistory.add(latestLearningMap.id)
      const submittedSource = agentSubmission ? accepted.messages.find(message => message.role === 'assistant'
        && message.agentState?.ui.presentations.some(card => card.id === agentSubmission!.presentationId)) : undefined
      if (agentSubmission && !submittedSource) throw new ConflictException('原互动卡片上下文不可用，请刷新后重试')
      if (submittedSource) recentHistory.add(submittedSource.id)
      // A retry can target an older accepted input. Keep that exact input once,
      // last in the request, independently of the recent-history window.
      const history = [...accepted.messages.filter(message => recentHistory.has(message.id) && message.id !== current.id), current]
      const recentImageIds = new Set(history.filter(m => m.imageId).slice(-3).map(m => m.id))
      const agentMessages = [...messages]
      for (const m of history) {
        if (m.id === assistantId || !m.content && !m.imageId && !m.agentState) continue
        if (m.role === 'assistant' && m.agentState) {
          messages.push(m.id === submittedSource?.id
            ? { role: 'user', content: coachAgentCardContext(m, agentSubmission!.presentationId) }
            : { role: 'assistant', content: coachAgentText(m.content, m.agentState) })
          agentMessages.push(...coachAgentHistory(m.content, m.agentState)); continue
        }
        const maximum = m.role === 'assistant' ? 2800 : 1000
        const historyContent = m.status === 'complete' ? m.content : `（以下为未完成的历史回复）${m.content}`
        // Drop oversized old protocol records whole; never send half a question
        // or answer JSON block. The current validated input is never compacted.
        if (m.id !== current.id && historyContent.length > maximum && /\[AI_COACH_(?:ANSWER|QUESTION)\]/.test(historyContent)) continue
        let parts: any = m.id === current.id ? m.content : compactConversationContent(historyContent, maximum)
        if (m.imageId && !recentImageIds.has(m.id)) parts += '\n历史图片：' + (accepted.collection.transcripts?.[m.id] || '原始图片已保存，本轮未展开；不要推断其中内容。')
        if (m.imageId && recentImageIds.has(m.id)) {
          const image = await this.prisma.wrongQuestionCoachingImage.findFirst({ where: { id: m.imageId, wrongQuestionId: id } })
          if (image) parts = [{ type: 'text', text: parts }, { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${Buffer.from(image.data).toString('base64')}` } }]
        }
        messages.push({ role: m.role, content: parts })
        agentMessages.push({ role: m.role, content: parts })
      }
      if (observation) { observation.context.messageCount = messages.length; observation.context.imageCount = messages.reduce((sum, m) => sum + (Array.isArray(m.content) ? m.content.filter((p: any) => p.type === 'image_url').length : 0), 0) }
      observation?.mark('contextReadyMs')
      if (resumed) agentMessages.push(...coachAgentHistory(resumed.content, resumed.agentState), { role: 'user', content: '上次回复中断，沿已保存正文和工具结果继续，不重复已有正文、卡片或工具操作。' })
      // owned() excludes photo-session stages; a collected photo origin only
      // constrains model selection here, not the native conversation's tools.
      const agent = isCoachUiVersion(body.agentUiVersion) ? await this.coach.prepareConversationAgent({
        mode: body.stage, hintOnly, messages: agentMessages, observation: observation?.context, photoStudyOrigin: row.photoStudyOrigin, originalAnswers: originalQuestion,
        componentVersion: !resumed || resumed.agentState?.componentVersion === componentVersion
          ? componentVersion : undefined,
      }) : null
      if (agent) {
        await this.change(userId, id, s => {
          const message = s.messages.find(item => item.id === assistantId)!
          if (message.status !== 'streaming' || message.agentState && message.agentState.runId !== runId) throw new ConflictException('本次回复已结束')
          message.agentState = readCoachAgentState(message.agentState) || newCoachAgentState(runId, body.agentUiVersion || 1)
          if (resumed && !sameCoachAgentBinding(message.agentState.binding, agent.binding)) throw new ConflictException('教练配置已变化，已保存内容保留，请重新发起交流。')
          message.agentState.binding = agent.binding
          if (agent.componentVersion) message.agentState.componentVersion = agent.componentVersion
        }, cancellation.signal)
        const assertActive = async (signal: AbortSignal) => {
          signal.throwIfAborted()
          const live = await this.owned(userId, id)
          const message = (live.coachingState as any)?.conversation?.messages.find((item: ConversationMessage) => item.id === assistantId)
          if (message?.status !== 'streaming' || message.agentState?.runId !== runId || message.agentState?.status !== 'running') throw new ConflictException('本次回复已结束')
          signal.throwIfAborted()
        }
        const savedWaiting = resumed?.agentState?.receipts.some(receipt => receipt.waiting)
        if (body.agentUiVersion === 2 && agent.sceneSystem && !resumed && !submission && !agentSubmission && !hintOnly &&
            !current.imageId && (body.stage === 'review' || body.stage === 'explain') &&
            (!row.photoStudyOrigin || (body.stage === 'explain' && !needsSource && !recentImageIds.size &&
              !legacy.some((m: any) => m.imageId) && agentMessages.every(m => typeof m.content === 'string'))) &&
            !accepted.messages.some(m => m.stage === body.stage && m.agentState?.status === 'waiting')) {
          illustration = await prepareIllustration(this.prisma, { userId, coach: 'wrong', target: id, turn: current.id,
            photoStudyOrigin: row.photoStudyOrigin, modelId: agent.binding.primary.modelId, routes: agentComponentRoutes(agent.binding) }, cancellation.signal)
        }
        const events = savedWaiting ? (async function* () { yield { type: 'completed' as const, waiting: true } })()
          : this.coach.runConversationAgent(agent, { runId, initialContent: resumed?.content, signal: cancellation.signal, assertActive,
          canIllustrate: illustration?.allowed,
          execute: async call => {
            if (hintOnly || call.name !== 'present_learning_ui') throw new BadRequestException('工具不可用')
            let output: any
            await this.change(userId, id, s => {
              const message = s.messages.find(item => item.id === assistantId)!
              const state = readCoachAgentState(message.agentState)
              if (message.status !== 'streaming' || !state || state.runId !== runId || state.status !== 'running') throw new ConflictException('本次回复已结束')
              const previous = state.receipts.find(item => item.callId === call.callId)
              if (previous) {
                if (previous.fingerprint !== call.inputFingerprint) throw new ConflictException('工具调用身份冲突')
                output = { output: previous.output, waiting: previous.waiting, presentation: state.ui.presentations.find(card => card.id === previous.presentationId) }; return
              }
              if (state.receipts.length >= 8) throw new BadRequestException('本轮工具调用已达上限')
              const input = call.input as CoachUiInput
              const presentation = createAgentPresentation(state, call.callId, input, call.afterTextOffset)
              if (input.replaces) {
                const source = s.messages.find(item => item.agentState?.ui.presentations.some(card => card.id === input.replaces))
                const oldState = source?.id === assistantId ? state : readCoachAgentState(source?.agentState)
                const old = oldState?.ui.presentations.find(card => card.id === input.replaces)
                if (!source || !oldState || !old || old.status !== 'active') throw new ConflictException('要替换的卡片已变化')
                old.status = 'superseded'; source.agentState = oldState
              }
              state.ui.presentations.push(presentation)
              const waiting = presentation.blocks.some(block => block.type === 'choice' || block.type === 'fill_blank')
              const result = { presentationId: presentation.id, saved: true, waitingForStudent: waiting }
              state.receipts.push({ callId: call.callId, name: call.name, fingerprint: call.inputFingerprint, input: coachAgentJson(call.input), output: result, afterTextOffset: call.afterTextOffset, presentationId: presentation.id, waiting })
              message.agentState = state; message.content = visibleWhileStreaming(body.stage, content); message.updatedAt = Date.now()
              output = { output: result, presentation, waiting }
            }, call.signal)
            hasAgentPresentations ||= !!output.presentation
            return output
          } })
        await assertActive(cancellation.signal)
        let published = content.length
        for await (const event of events) {
          if (event.type === 'tool_status') continue
          if (event.type === 'text_delta') {
            content += event.text
            if (hintOnly) continue
            const visible = visibleWhileStreaming(body.stage, content)
            if (visible.length === published) continue
            await this.change(userId, id, s => {
              const message = s.messages.find(item => item.id === assistantId)!
              if (message.status !== 'streaming' || message.agentState?.runId !== runId) throw new ConflictException('本次回复已结束')
              message.content = visible; message.updatedAt = Date.now()
            }, cancellation.signal)
            stream?.onDelta(visible.slice(published))
            published = visible.length
          } else if (event.type === 'ui') {
            const live = await this.owned(userId, id)
            const message = (live.coachingState as any).conversation.messages.find((item: ConversationMessage) => item.id === assistantId)
            if (message?.status !== 'streaming' || message.agentState?.runId !== runId) throw new ConflictException('本次回复已结束')
            const replaced = event.presentation.replaces ? (live.coachingState as any).conversation.messages.find((item: ConversationMessage) => item.id !== assistantId && item.agentState?.ui.presentations.some(card => card.id === event.presentation.replaces)) : undefined
            stream?.onAgentUi?.(publicCoachAgentUi(message.agentState)!, replaced ? [{ messageId: replaced.id, agentUi: publicCoachAgentUi(replaced.agentState)! }] : undefined)
          } else {
            finished = true; agentWaiting = event.waiting
            if ('illustration' in event && !agentWaiting && !hasAgentPresentations) choice = event.illustration
          }
        }
      } else {
      if (resumed) throw new ConflictException('教练配置已变化，已保存内容保留，请确认模型工具能力后继续')
      const iterator = this.coach.discussLearningStream({ mode: body.stage, hintOnly, messages, componentVersion, observation: observation?.context,
        targetKind: 'wrong-question', originalAnswers: originalQuestion }, cancellation.signal, row.photoStudyOrigin)[Symbol.asyncIterator]()
      let cursor = 0, lastFlush = 0
      const flush = async () => {
        if (hintOnly) {
          // Keep the same stop/stage checks while the short hint is private.
          if (cursor === content.length) return
          const live = await this.owned(userId, id)
          const state = (live.coachingState as any)?.conversation as WrongQuestionConversation | undefined
          if (state?.messages.find(m => m.id === assistantId)?.status !== 'streaming') {
            stopped = true; abort(); return
          }
          cursor = content.length; lastFlush = Date.now()
          return
        }
        const visible = visibleWhileStreaming(body.stage, content)
        if (visible.length === cursor) return
        const saving = performance.now()
        await this.change(userId, id, s => {
          const m = s.messages.find(m => m.id === assistantId)!
          if (m.agentState && m.agentState.runId !== runId) throw new ConflictException('本次回复已结束')
          if (m.status !== 'streaming' || m.agentState && m.agentState.runId !== runId) { stopped = true; return }
          m.content = visible; m.updatedAt = Date.now()
        })
        observation?.add('streamSaveMs', performance.now() - saving)
        if (stopped) { abort(); return }
        observation?.mark('firstDeltaMs')
        stream?.onDelta(visible.slice(cursor))
        cursor = visible.length; lastFlush = Date.now()
      }
      try {
        while (true) {
          const next = await nextOrAbort(iterator, cancellation.signal)
          if (next.done) {
            observation?.mark('modelFinishedMs'); await flush(); finished = !stopped
            break
          }
          if (next.value) observation?.mark('modelFirstContentMs')
          content += next.value
          // Check the first chunk immediately, then batch small deltas.
          if (!cursor || Date.now() - lastFlush >= 150 || content.length - cursor >= 512) await flush()
          if (stopped) break
        }
      } finally { void iterator.return?.().catch(() => undefined) }
      }
      // Never repair or persist an unsolicited legacy card in a hint turn.
      if (finished && hintOnly) content = practiceHintText(content, true, resumed?.content)
      if (finished && content.includes('[AI_COACH_QUESTION]') && !taskFromMessage(content)) {
        finished = false
        const prefix = content.slice(0, content.indexOf('[AI_COACH_QUESTION]')).trim()
        try {
          const repaired = await nextOrAbort({ next: async () => ({ done: false, value: await this.coach.repairConversationCard(content, row.photoStudyOrigin) }) }, cancellation.signal)
          const card = repaired.value
          content = prefix + '\n\n[AI_COACH_QUESTION]' + JSON.stringify(card) + '[/AI_COACH_QUESTION]'
        } catch {
          cancellation.signal.throwIfAborted()
          content = prefix + '\n\n这道练习暂时没准备好。你可以继续和教练讨论，或换一道练习。'
        }
        finished = true
      }
      if (finished && body.stage === 'practice' && !hasAgentPresentations) {
        const practiceCard = practiceCardWithExplicitReason(content)
        const task = practiceCard.task
        content = practiceCard.content
        if (task && textObjectiveCard(task, content)) {
          finished = false
          const type = task.type === 'single_choice' ? '单选' : task.type === 'multiple_choice' ? '多选' : '判断'
          const verified = await this.finalizePracticeCard(content, task, row.photoStudyOrigin, cancellation.signal,
            () => this.coach.discussLearningStream({ mode: 'practice', targetKind: 'wrong-question', observation: observation?.context,
              messages: [...messages, { role: 'user', content: `刚生成的题无法可靠核对。请围绕同一知识点另出一道完整的${type}题，保持题卡协议。题干仅供定位知识点：${JSON.stringify(task.stem)}` }],
            }, cancellation.signal, row.photoStudyOrigin), observation)
          cancellation.signal.throwIfAborted()
          content = verified.content
          objectiveVerification = verified.objectiveVerification
          finished = true
        }
      }
      }
    } finally {
      clearTimeout(deadline); stream?.signal.removeEventListener('abort', abort)
      if (!finished) content = hintOnly ? practiceHintText(content, false, resumed?.content) : visibleWhileStreaming(body.stage, content)
      const saving = performance.now()
      const replacing = finished && body.stage === 'practice' && !body.imageId && !submission && !agentSubmission && isExplicitPracticeReplacement(body.message)
      let repeatedCard = false
      const saved = await this.change(userId, id, s => {
        repeatedCard = false
        const m = s.messages.find(m => m.id === assistantId)!
        if (m.agentState && m.agentState.runId !== runId) throw new ConflictException('本次回复已结束')
        if (m.status === 'streaming' && (!m.agentState || m.agentState.runId === runId)) {
          repeatedCard = replacing && repeatedPracticeTextCard(s.messages, m, content)
          m.content = repeatedCard ? '' : content; m.status = finished && !repeatedCard && (content.trim() || m.agentState?.ui.presentations.length) ? 'complete' : stream?.signal.aborted ? 'stopped' : 'failed'; m.updatedAt = Date.now()
          if (m.status === 'complete' && objectiveVerification) m.objectiveVerification = objectiveVerification
          if (m.agentState) m.agentState.status = m.status === 'complete' ? agentWaiting ? 'waiting' : 'completed' : m.status === 'stopped' ? 'stopped' : 'failed'
          if (m.agentState?.status === 'completed' && choice && illustration?.allowed() && !m.agentState.ui.presentations.length) {
            m.agentState.ui.illustration = illustration.reference
          }
          if (m.status === 'complete' && submission && assessment) {
            s.practiceSubmissions ||= []
            if (!s.practiceSubmissions.some(item => item.requestId === body.requestId)) s.practiceSubmissions.push({ ...submission, ...assessment, requestId: body.requestId })
          }
        }
        if (observation) observation.context.replyStatus = m.status
        if (s.collection.status !== 'running') s.collection = { ...s.collection, status: 'pending', attempts: 0, dueAt: s.stage === 'review' ? Date.now() : Date.now() + idleMs }
      })
      observation?.add('finalSaveMs', performance.now() - saving)
      if (choice && illustration && saved.messages.some(m => m.id === assistantId && m.agentState?.ui.illustration === illustration?.reference)) {
        void illustration.start(choice)
      }
      if (hintOnly && finished && !stream?.signal.aborted) {
        const reply = saved.messages.find(m => m.id === assistantId)
        const prior = resumed?.content || ''
        if (reply?.status === 'complete' && (!reply.agentState || reply.agentState.runId === runId)) {
          const delta = reply.content.startsWith(prior) ? reply.content.slice(prior.length) : ''
          if (delta) { observation?.mark('firstDeltaMs'); stream?.onDelta(delta) }
        }
      }
      if (repeatedCard) throw new ServiceUnavailableException('这道练习与当前题目重复，原题和已保存的作答仍在，请重新回复。')
    }
  }
}

function compactConversationContent(content: string, maximum: number) {
  if (content.length <= maximum) return content
  const head = Math.ceil(maximum * 0.7)
  return `${content.slice(0, head)}\n[历史对话已压缩，保留开头和结尾]\n${content.slice(-(maximum - head))}`
}

function nextOrAbort<T>(iterator: AsyncIterator<T>, signal: AbortSignal): Promise<IteratorResult<T>> {
  return new Promise((resolve, reject) => {
    const abort = () => { cleanup(); reject(new Error('回复已停止')) }
    const cleanup = () => signal.removeEventListener('abort', abort)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) { abort(); return }
    iterator.next().then(result => { cleanup(); resolve(result) }, error => { cleanup(); reject(error) })
  })
}
