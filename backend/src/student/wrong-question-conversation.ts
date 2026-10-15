import type { WrongQuestionLatency } from './wrong-question-latency'
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import type { StudentWrongQuestionAiAnalysisService } from './student-wrong-question-ai-analysis.service'
import { saveUploadedCoaching } from '../learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { cropRegions, validateRegions } from './photo-study/photo-regions'
import type { Region } from './photo-study/photo-study.types'
import { taskFromMessage, readCoachAnswer, validateCoachAnswer, type CoachTask } from './wrong-question-card-protocol'
import type { DialogueAssessment } from './wrong-question-dialogue-practice'

export type ConversationStage = 'guide' | 'explain' | 'practice' | 'review'
export type ConversationMessage = { id: string; role: 'user' | 'assistant'; content: string; stage: ConversationStage; status: 'complete' | 'streaming' | 'stopped' | 'failed'; replyTo?: string; requestId?: string; imageId?: number; updatedAt: number }
export type WrongQuestionConversation = {
  sessionId: string; stage: ConversationStage; messages: ConversationMessage[]; drafts: Partial<Record<ConversationStage, string>>
  completion?: { requestId: string; completedAt: string }
  controls: Array<{ requestId: string; fingerprint: string }>; revision: number
  practiceSubmissions?: Array<DialogueAssessment & { requestId: string; questionId: string; questionMessageId: string; questionType: CoachTask['type']; answer: string }>
  collection: { status: 'pending' | 'running' | 'complete' | 'failed'; dueAt: number; through: number; attempts: number; summary?: string; items?: any[]; transcripts?: Record<string, string>; sourceText?: string; token?: string }
}
export type PublicWrongQuestionConversation = Omit<WrongQuestionConversation, 'completion'> & { completion?: { completedAt: string }; canComplete?: boolean }
export type ConversationStream = { onDelta: (content: string) => void; onAccepted?: (value: PublicWrongQuestionConversation) => void; signal: AbortSignal; observation?: WrongQuestionLatency }
const stages = ['guide', 'explain', 'practice', 'review']
const idleMs = 5 * 60_000

function requestsOriginalDiagram(message: string) {
  return /(?:画|绘|作|补).{0,16}(?:图|示意|几何)|(?:图|示意图|几何图).{0,16}(?:画|绘|作|补)|(?:出|生成).{0,16}(?:带图|图形|几何图)/.test(message)
}

/** Private implementation of the existing uploaded wrong-question service, not a second learning owner. */
export class WrongQuestionConversationSession {
  constructor(private readonly prisma: PrismaClient, private readonly coach: StudentWrongQuestionAiAnalysisService) {}

  private async owned(userId: number, id: number) {
    const row = await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, include: { question: { include: { options: true } } } })
    if (!row) throw new NotFoundException('错题不存在')
    const photo = await this.prisma.photoStudyCandidate?.findFirst({ where: { wrongQuestionId: id, batch: { userId }, wrongQuestion: { userId } }, select: { status: true, session: { select: { id: true } } } })
    if (photo && (photo.status !== 'collected' || photo.session)) throw new ConflictException('此题使用拍题四步辅导，请返回当前学习会话')
    return { ...row, photoStudyOrigin: !!photo }
  }

  async requireTarget(userId: number, id: number) { await this.owned(userId, id) }

  private async source(userId: number, id: number, photo: boolean) {
    if (!photo) return this.prisma.studentWrongQuestionSourceImage.findFirst({ where: { wrongQuestionId: id } })
    const candidate = await this.prisma.photoStudyCandidate.findFirst({ where: { wrongQuestionId: id, status: 'collected', session: null, batch: { userId }, wrongQuestion: { userId } }, include: { batch: { include: { pages: true } } } })
    if (!candidate) throw new NotFoundException('原题图片不存在')
    return cropRegions(validateRegions(candidate.regions as Region[], candidate.batch.pages), candidate.batch.pages)
  }

  private initial(row: any): WrongQuestionConversation {
    return { sessionId: `wrong-question:${row.id}`, stage: row.coachingState?.viewPhase || row.coachingState?.phase || 'guide', messages: [], drafts: {}, controls: [], revision: 0,
      collection: { status: 'complete', dueAt: 0, through: 0, attempts: 0 } }
  }

  // Every writer reloads and merges. A late stream can only update its own still-active message.
  private async change(userId: number, id: number, edit: (state: WrongQuestionConversation) => void) {
    for (let retry = 0; retry < 8; retry++) {
      const row = await this.owned(userId, id)
      const state: WrongQuestionConversation = structuredClone((row.coachingState as any)?.conversation || this.initial(row))
      edit(state)
      state.revision++
      const next = { version: 0, phase: 'guide', messages: [], ...(row.coachingState as any || {}), conversation: state }
      const saved = await saveUploadedCoaching(this.prisma, { id, userId }, { expected: row.coachingState, next })
      if (saved.count) return state
    }
    throw new ConflictException('记录正在同步，请重试；已经保存的内容不会丢失')
  }

  async read(userId: number, id: number) {
    const row = await this.owned(userId, id)
    let state: WrongQuestionConversation = (row.coachingState as any)?.conversation || this.initial(row)
    if (state.messages.some(m => m.status === 'streaming' && Date.now() - m.updatedAt > 110_000)) {
      state = await this.change(userId, id, s => { for (const m of s.messages) if (m.status === 'streaming' && Date.now() - m.updatedAt > 110_000) m.status = 'failed' })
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
      for (const m of s.messages) if (m.status === 'streaming') m.status = 'failed'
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
    const selected = structuredClone(state.messages.slice(Math.max(0, from - 20), through))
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
    return { ...state, completion: state.completion ? { completedAt: state.completion.completedAt } : undefined, controls: [], collection, canComplete: !!state.practiceSubmissions?.some(item => item.verdict === 'correct') }
  }

  async action(userId: number, id: number, body: any, stream?: ConversationStream) {
    if (!body || typeof body.requestId !== 'string' || !/^[-a-zA-Z0-9]{8,80}$/.test(body.requestId) || !stages.includes(body.stage) || typeof body.message !== 'string' || body.message.length > 4000) throw new BadRequestException('学习请求格式不正确')
    if (['conversation_stage', 'conversation_stop', 'conversation_end', 'conversation_collect', 'conversation_complete'].includes(body.action)) {
      await this.change(userId, id, s => {
        const fingerprint = JSON.stringify([body.action, body.stage, body.targetStage || null, body.message])
        const old = s.controls.find(item => item.requestId === body.requestId)
        if (old) { if (old.fingerprint !== fingerprint) throw new ConflictException('同一请求的内容不能改变'); return }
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
          for (const m of s.messages) if (m.status === 'streaming') m.status = 'stopped'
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
    if (body.action !== 'conversation_send' || (!body.message.trim() && !body.imageId)) throw new BadRequestException('请填写消息')
    const row = await this.owned(userId, id)
    const submission = readCoachAnswer(body.message)
    let submittedCard: CoachTask | undefined
    if (body.imageId !== undefined && (!Number.isSafeInteger(body.imageId) || !await this.prisma.wrongQuestionCoachingImage.findFirst({ where: { id: body.imageId, wrongQuestionId: id } }))) throw new BadRequestException('解题图片不存在')
    let assistantId = randomUUID(), replay = false
    const accepted = await this.change(userId, id, s => {
      replay = false
      const user = s.messages.find(m => m.role === 'user' && m.requestId === body.requestId)
      if (user && (user.content !== body.message.trim() || user.stage !== body.stage || user.imageId !== body.imageId)) throw new ConflictException('同一请求的内容不能改变')
      if (user) {
        const previous = s.messages.filter(m => m.replyTo === user.id).at(-1)
        if (previous?.status === 'complete' || previous?.status === 'streaming' && Date.now() - previous.updatedAt < 110_000) { replay = true; return }
      }
      if (s.stage !== body.stage) throw new ConflictException('步骤已更新，请同步后继续')
      if (submission) {
        const bound = s.messages.find(m => m.id === submission.questionMessageId && m.role === 'assistant' && m.stage === 'practice' && m.status === 'complete')
        const latestCard = s.messages.filter(m => m.role === 'assistant' && m.stage === 'practice' && m.status === 'complete' && m.content.includes('[AI_COACH_QUESTION]')).at(-1)
        submittedCard = bound && taskFromMessage(bound.content)
        if (body.stage !== 'practice' || !submittedCard || bound !== latestCard || submittedCard.id !== submission.questionId || submittedCard.type !== submission.questionType) throw new ConflictException('题目已变化，请同步后再提交')
        if (submittedCard.type !== 'open') validateCoachAnswer(submittedCard, submission.answer)
        if (s.practiceSubmissions?.some(item => item.questionMessageId === bound!.id && item.verdict === 'correct')) throw new ConflictException('本题作答已确认，请继续练习或完成本题')
      }
      for (const m of s.messages) if (m.status === 'streaming') {
        if (Date.now() - m.updatedAt < 110_000) throw new ConflictException('教练仍在回复，可以先暂停')
        m.status = 'failed'
      }
      const student: ConversationMessage = user || { id: randomUUID(), role: 'user', content: body.message.trim(), stage: s.stage, status: 'complete', requestId: body.requestId, ...(body.imageId ? { imageId: body.imageId } : {}), updatedAt: Date.now() }
      if (!user) s.messages.push(student)
      s.messages.push({ id: assistantId, replyTo: student.id, role: 'assistant', content: '', stage: s.stage, status: 'streaming', updatedAt: Date.now() })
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
    const cancellation = new AbortController()
    const abort = () => cancellation.abort()
    stream?.signal.addEventListener('abort', abort, { once: true })
    if (stream?.signal.aborted) abort()
    const deadline = setTimeout(abort, 100_000)
    let content = '', finished = false, stopped = false
    let assessment: DialogueAssessment | undefined
    try {
      if (submission && submittedCard) {
        const image = body.imageId ? await this.prisma.wrongQuestionCoachingImage.findFirst({ where: { id: body.imageId, wrongQuestionId: id } }) : undefined
        const judged = await nextOrAbort<DialogueAssessment>({ next: async () => ({ done: false, value: await this.coach.assessConversationCard(submittedCard!, submission.answer, row.photoStudyOrigin, image ?? undefined) }) }, cancellation.signal)
        if (judged.done || !judged.value) throw new Error('本次作答尚未获得完整核对结果，请重试')
        assessment = judged.value
        cancellation.signal.throwIfAborted()
        content = assessment.feedback
        finished = true
      } else {
      const messages: any[] = [{ role: 'user', content: '原题资料（仅作参考，不能把历史参考答案当作判分依据）：' + JSON.stringify({ wrongQuestionId: id, title: row.question.title, options: row.question.options.map(({ label, content }) => ({ label, content })), originalAnswer: row.userAnswer }) }]
      const hasCompleteLearningMap = accepted.messages.some(message => message.role === 'assistant' && message.stage === 'guide' && message.status === 'complete' && message.content.trim()
        && accepted.messages.some(request => request.id === message.replyTo && request.role === 'user' && /学习地图/.test(request.content)))
      if (!hasCompleteLearningMap || requestsOriginalDiagram(body.message)) {
        const source = await this.source(userId, id, row.photoStudyOrigin)
        if (source) messages.push({ role: 'user', content: [{ type: 'text', text: '这是本次学习的原题图片。看不清时请学生补充，不猜测条件。' }, { type: 'image_url', image_url: { url: `data:${source.mimeType};base64,${Buffer.from(source.data).toString('base64')}` } }] })
      }
      // Old records are read-only context. New question/answer pairs have stable message identities.
      const legacy = (row.coachingState as any)?.messages || []
      messages.push(...legacy.slice(-12).map((m: any) => ({ role: m.role, content: m.content })))
      const latestLearningMap = [...accepted.messages].reverse().find(message => message.role === 'assistant' && message.stage === 'guide' && message.status === 'complete' && message.content.trim()
        && accepted.messages.some(request => request.id === message.replyTo && request.role === 'user' && /学习地图/.test(request.content)))
      const recentHistory = new Set(accepted.messages.slice(-14).map(message => message.id))
      if (latestLearningMap) recentHistory.add(latestLearningMap.id)
      // A retry can target an older accepted input. Keep that exact input once,
      // last in the request, independently of the recent-history window.
      const history = [...accepted.messages.filter(message => recentHistory.has(message.id) && message.id !== current.id), current]
      const recentImageIds = new Set(history.filter(m => m.imageId).slice(-3).map(m => m.id))
      for (const m of history) {
        if (m.id === assistantId || !m.content && !m.imageId) continue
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
      }
      if (observation) { observation.context.messageCount = messages.length; observation.context.imageCount = messages.reduce((sum, m) => sum + (Array.isArray(m.content) ? m.content.filter((p: any) => p.type === 'image_url').length : 0), 0) }
      observation?.mark('contextReadyMs')
      const iterator = this.coach.discussLearningStream({ mode: body.stage, messages, observation: observation?.context }, cancellation.signal, row.photoStudyOrigin)[Symbol.asyncIterator]()
      let published = 0, lastFlush = 0
      const flush = async () => {
        if (content.length === published) return
        const saving = performance.now()
        await this.change(userId, id, s => {
          const m = s.messages.find(m => m.id === assistantId)!
          if (m.status !== 'streaming') { stopped = true; return }
          m.content = content; m.updatedAt = Date.now()
        })
        observation?.add('streamSaveMs', performance.now() - saving)
        if (stopped) { abort(); return }
        observation?.mark('firstDeltaMs')
        stream?.onDelta(content.slice(published))
        published = content.length; lastFlush = Date.now()
      }
      try {
        while (true) {
          const next = await nextOrAbort(iterator, cancellation.signal)
          if (next.done) {
            observation?.mark('modelFinishedMs'); await flush(); finished = !stopped
            if (finished && content.includes('[AI_COACH_QUESTION]') && !taskFromMessage(content)) {
              const prefix = content.slice(0, content.indexOf('[AI_COACH_QUESTION]')).trim()
              try {
                const repaired = await nextOrAbort({ next: async () => ({ done: false, value: await this.coach.repairConversationCard(content, row.photoStudyOrigin) }) }, cancellation.signal)
                const card = repaired.value
                content = prefix + '\n\n[AI_COACH_QUESTION]' + JSON.stringify(card) + '[/AI_COACH_QUESTION]'
              } catch {
                cancellation.signal.throwIfAborted()
                content = prefix + '\n\n这道练习暂时没准备好。你可以继续和教练讨论，或换一道练习。'
              }
            }
            break
          }
          if (next.value) observation?.mark('modelFirstContentMs')
          content += next.value
          // First text is immediate; subsequent tiny tokens share a bounded persistence batch.
          if (!published || Date.now() - lastFlush >= 150 || content.length - published >= 512) await flush()
          if (stopped) break
        }
      } finally { void iterator.return?.().catch(() => undefined) }
      }
    } finally {
      clearTimeout(deadline); stream?.signal.removeEventListener('abort', abort)
      const saving = performance.now()
      await this.change(userId, id, s => {
        const m = s.messages.find(m => m.id === assistantId)!
        if (m.status === 'streaming') {
          m.content = content; m.status = finished && content.trim() ? 'complete' : stream?.signal.aborted ? 'stopped' : 'failed'; m.updatedAt = Date.now()
          if (m.status === 'complete' && submission && assessment) {
            s.practiceSubmissions ||= []
            if (!s.practiceSubmissions.some(item => item.requestId === body.requestId)) s.practiceSubmissions.push({ ...submission, ...assessment, requestId: body.requestId })
          }
        }
        if (observation) observation.context.replyStatus = m.status
        if (s.collection.status !== 'running') s.collection = { ...s.collection, status: 'pending', attempts: 0, dueAt: s.stage === 'review' ? Date.now() : Date.now() + idleMs }
      })
      observation?.add('finalSaveMs', performance.now() - saving)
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
