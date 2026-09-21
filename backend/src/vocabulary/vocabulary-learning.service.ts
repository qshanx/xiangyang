import { BadRequestException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { CHAT_COMPLETION_PORT, type ChatCompletionPort } from '../learning-core/ports/chat-completion.port'
import { chineseAnswerCandidates, normalizeChineseAnswer, normalizeEnglishAnswer, scheduleVocabularyReview, type VocabularyVerdict } from './vocabulary-scheduler'

type Scope = { grade: string; edition: string; volume: string; unitCode?: string }
type ImportEntry = Scope & { unitCode: string; unitTitle: string; sortOrder: number; word: string; meaning: string; partOfSpeech?: string; phonetic?: string; example?: string; exampleTranslation?: string; contextHintZh?: string; acceptedEnglish?: string[]; acceptedChinese?: string[]; sourceNote?: string }
type Direction = 'english_to_chinese' | 'chinese_to_english'
type RoundTask = { id: string; roundId: string; entryId: string; direction: Direction; kind: 'review' | 'new'; position: number; status: string; verdict?: VocabularyVerdict | 'revealed'; entry: any }
const LOCAL_DEMO_SCOPE = { grade: '七年级', edition: '人教版（本机样例）', volume: '上册', unitCode: 'LOCAL-DEMO' }
const DEFAULT_DAILY_NEW_WORD_QUOTA = 5
export const DAILY_NEW_WORD_QUOTAS = new Set([5, 8, 10])
const MAX_DAILY_NEW_WORD_QUOTA = 10
const MAX_DAILY_REVIEW_TASKS = 10

@Injectable()
export class VocabularyLearningService {
  constructor(private readonly prisma: any, @Inject(CHAT_COMPLETION_PORT) private readonly chat: ChatCompletionPort) {}

  /** 首页读取进度，不创建词汇轮次；两个作答方向按词条去重计数。 */
  async overviewForLearner(learnerId: number) {
    const entries = await this.prisma.vocabularyEntry.findMany({
      where: this.studentFacingContent(),
      select: { id: true, grade: true, edition: true, volume: true },
    })
    const entryIds = entries.map((entry: any) => entry.id)
    const [states, directions] = await Promise.all([
      this.prisma.vocabularyLearningState.findMany({
        where: { learnerId, entryId: { in: entryIds } },
        select: { entryId: true, firstDirectionDone: true, reverseDirectionDone: true },
      }),
      this.prisma.vocabularyDirectionState.findMany({
        where: { learnerId, entryId: { in: entryIds } },
        select: { entryId: true, dueAt: true, pausedAt: true },
      }),
    ])
    const byEntry = new Map<string, any>(states.map((state: any) => [state.entryId, state]))
    const now = Date.now()
    const due = new Set(directions.filter((state: any) => state.dueAt && new Date(state.dueAt).getTime() <= now).map((state: any) => state.entryId))
    const paused = new Set(directions.filter((state: any) => state.pausedAt).map((state: any) => state.entryId))
    const scopes = new Map<string, Pick<Scope, 'grade' | 'edition' | 'volume'> & { dueCount: number; unfinishedCount: number; pausedCount: number }>()
    for (const entry of entries) {
      const key = JSON.stringify([entry.grade, entry.edition, entry.volume])
      let item = scopes.get(key)
      if (!item) {
        item = { grade: entry.grade, edition: entry.edition, volume: entry.volume, dueCount: 0, unfinishedCount: 0, pausedCount: 0 }
        scopes.set(key, item)
      }
      if (due.has(entry.id)) item.dueCount++
      if (paused.has(entry.id)) item.pausedCount++
      const state = byEntry.get(entry.id)
      if (!state?.firstDirectionDone || !state?.reverseDirectionDone) item.unfinishedCount++
    }
    return { scopes: [...scopes.values()] }
  }

  async listPublishedScopes(learnerId?: number) {
    const rows = await this.prisma.vocabularyEntry.findMany({ where: this.studentFacingContent(), select: { id: true, grade: true, edition: true, volume: true, unitCode: true, unitTitle: true, sortOrder: true }, orderBy: [{ sortOrder: 'asc' }] })
    const states = learnerId === undefined ? [] : await this.prisma.vocabularyLearningState.findMany({ where: { learnerId, entryId: { in: rows.map((row: any) => row.id) } } })
    const profile = learnerId === undefined ? undefined : await this.prisma.studentProfile.findUnique({ where: { userId: learnerId }, include: { grade: true } })
    const stateByEntry = new Map<string, any>(states.map((state: any) => [state.entryId, state]))
    const scopes = new Map<string, { grade: string; edition: string; volume: string; entries: any[] }>()
    for (const row of rows) {
      const key = `${row.grade}\u0000${row.edition}\u0000${row.volume}`
      const scope: { grade: string; edition: string; volume: string; entries: any[] } = scopes.get(key) ?? { grade: row.grade, edition: row.edition, volume: row.volume, entries: [] }
      scope.entries.push(row)
      scopes.set(key, scope)
    }
    return [...scopes.values()].map(scope => ({ grade: scope.grade, edition: scope.edition, volume: scope.volume, recommended: profile?.grade?.name === scope.grade, lessons: this.lessons(scope.entries, stateByEntry) }))
  }

  async importDrafts(_actorId: number, entries: ImportEntry[]) {
    if (!Array.isArray(entries) || entries.length < 1 || entries.length > 1000) throw new BadRequestException('一次导入 1 至 1000 个词条')
    const rows: any[] = []
    for (const source of entries) {
      const entry = this.validateImport(source)
      const latest = await this.prisma.vocabularyEntry.findFirst({ where: { grade: entry.grade, edition: entry.edition, volume: entry.volume, unitCode: entry.unitCode, word: entry.word }, orderBy: { version: 'desc' }, select: { version: true } })
      const version = (latest?.version ?? 0) + 1
      rows.push(await this.prisma.vocabularyEntry.create({ data: { ...entry, version, contentHash: this.hash({ ...entry, version }), status: 'draft' } }))
    }
    return rows.map((entry: any) => this.adminEntry(entry))
  }

  async generateBritishAudio(entryId: string) {
    const entry = await this.prisma.vocabularyEntry.findUnique({ where: { id: entryId } })
    if (!entry) throw new BadRequestException('词条不存在')
    const endpoint = process.env.VOCABULARY_TTS_URL
    if (!endpoint) throw new ServiceUnavailableException('英音生成服务尚未配置')
    const response = await fetch(`${endpoint.replace(/\/$/, '')}/v1/audio/speech`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: entry.word, voice: 'bf_emma', locale: 'en-GB', entryRef: `vocabulary-entry:${entry.id}` }) })
    if (!response.ok) throw new ServiceUnavailableException('英音生成服务暂不可用')
    const output = await response.json() as { audioRef?: string; ipa?: string }
    if (!output.audioRef || !output.ipa) throw new ServiceUnavailableException('英音服务没有返回可保存的音频或音标')
    return this.adminEntry(await this.prisma.vocabularyEntry.update({ where: { id: entry.id }, data: { wordAudioRef: output.audioRef, phonetic: output.ipa, accent: 'en-GB' } }))
  }

  async publish(entryId: string) {
    const entry = await this.prisma.vocabularyEntry.findUnique({ where: { id: entryId } })
    if (!entry) throw new BadRequestException('词条不存在')
    if (!entry.wordAudioRef || !entry.phonetic) throw new BadRequestException('英音和学生音标生成完成后才能发布')
    return this.adminEntry(await this.prisma.vocabularyEntry.update({ where: { id: entryId }, data: { status: 'published', publishedAt: new Date() } }))
  }

  async listAdminEntries(status?: string) { return (await this.prisma.vocabularyEntry.findMany({ where: status ? { status } : undefined, orderBy: [{ createdAt: 'desc' }], take: 200 })).map((entry: any) => this.adminEntry(entry)) }

  async planForLearner(learnerId: number, scope: Scope, newWordQuota?: number) {
    const plan = await this.buildRoundPlan(learnerId, scope, newWordQuota)
    if ('status' in plan) return plan
    return {
      status: 'ready' as const,
      lesson: plan.lesson,
      dueReviewCount: plan.dueTasks.length,
      newWordCount: new Set(plan.newTasks.map(task => task.entryId)).size,
      totalTaskCount: plan.tasks.length,
      newWordQuota: plan.newWordQuota,
      activeRound: await this.activeRound(learnerId, plan.scope),
    }
  }

  async startRound(learnerId: number, scope: Scope, newWordQuota?: number) {
    const requestedQuota = this.newWordQuota(newWordQuota)
    const requestedActive = await this.activeRound(learnerId, scope)
    if (requestedActive) {
      await this.adjustActiveRound(learnerId, requestedActive, requestedQuota)
      await this.beginStudySession(learnerId, requestedActive, requestedQuota)
      return this.nextForLearner(learnerId, scope, undefined, requestedQuota)
    }
    const plan = await this.buildRoundPlan(learnerId, scope, newWordQuota)
    if ('status' in plan) return plan
    const existing = await this.activeRound(learnerId, plan.scope)
    if (existing) {
      await this.adjustActiveRound(learnerId, existing, plan.newWordQuota)
      await this.beginStudySession(learnerId, existing, plan.newWordQuota)
      return this.nextForLearner(learnerId, plan.scope, undefined, plan.newWordQuota)
    }
    const round = await this.prisma.vocabularyLearningRound.create({
      data: {
        learnerId, grade: plan.scope.grade, edition: plan.scope.edition, volume: plan.scope.volume, unitCode: plan.lesson.code, dailyNewWordQuota: plan.newWordQuota,
        tasks: { create: plan.tasks.map((task, index) => ({ entryId: task.entryId, direction: task.direction, kind: task.kind, position: index + 1 })) },
      },
    })
    for (const entryId of new Set(plan.newTasks.map(task => task.entryId))) {
      await this.prisma.vocabularyLearningState.upsert({ where: { learnerId_entryId: { learnerId, entryId } }, create: { learnerId, entryId }, update: {} })
    }
    await this.beginStudySession(learnerId, round, plan.newWordQuota)
    return this.nextForLearner(learnerId, { ...plan.scope, unitCode: plan.lesson.code }, round.id, plan.newWordQuota)
  }

  async nextForLearner(learnerId: number, scope: Scope, expectedRoundId?: string, newWordQuota?: number) {
    const round = await this.activeRound(learnerId, scope, expectedRoundId)
    if (!round) return { status: 'not_started' as const, message: '请先查看本轮任务，再开始学习。' }
    const dailyTaskLimit = this.dailyTaskLimit(round, newWordQuota)
    if (this.isLegacyRound(round) && this.completedToday(round) >= dailyTaskLimit) {
      await this.finishStudySession(learnerId, round.id, 'completed')
      return { status: 'daily_complete' as const, round: this.legacyRoundSummary(round), message: '今天的任务已完成，明天继续其余单词。' }
    }
    const task = round.tasks.find((item: RoundTask) => item.status !== 'advanced')
    if (!task) {
      await this.prisma.vocabularyLearningRound.update({ where: { id: round.id }, data: { status: 'completed', completedAt: new Date() } })
      await this.finishStudySession(learnerId, round.id, 'completed')
      const state = await this.roundSummary(learnerId, round)
      return { status: 'round_complete' as const, ...state, message: '这一轮学习完成了；需要巩固的词已安排后续复习。' }
    }
    return this.card(task, round, dailyTaskLimit)
  }

  async advanceRoundTask(learnerId: number, taskId: string) {
    const task = await this.prisma.vocabularyLearningRoundTask.findFirst({ where: { id: taskId, round: { learnerId, status: 'active' } }, include: { round: true } })
    if (!task) throw new BadRequestException('当前题已失效，请重新加载')
    await this.requireActiveStudySession(learnerId, task.roundId)
    if (task.status === 'pending') throw new BadRequestException('请先作答或查看答案')
    if (task.status !== 'advanced') await this.prisma.vocabularyLearningRoundTask.update({ where: { id: task.id }, data: { status: 'advanced', completedAt: new Date() } })
    await this.touchStudySession(learnerId, task.roundId)
    return this.nextForLearner(learnerId, this.roundScope(task.round), task.roundId)
  }

  async answer(learnerId: number, taskId: string, direction: Direction, answer: string, isRetry = false, requestId?: string, hintUsed = false) {
    if (!answer?.trim() || answer.length > 500) throw new BadRequestException('请填写答案')
    const stableRequestId = requestId?.trim()
    if (stableRequestId && stableRequestId.length > 100) throw new BadRequestException('请求标识无效，请重试')
    if (stableRequestId) {
      const priorAttempt = await this.prisma.vocabularyAttempt.findUnique({ where: { learnerId_requestId: { learnerId, requestId: stableRequestId } }, include: { entry: true } })
      if (priorAttempt) return this.answerResult(priorAttempt.entry, priorAttempt.direction, priorAttempt.verdict, undefined, false)
    }
    const task = await this.currentRoundTask(learnerId, taskId)
    await this.requireActiveStudySession(learnerId, task.roundId)
    if (task.direction !== direction) throw new BadRequestException('题目方向不匹配，请重新加载')
    if (task.status === 'answered' && !isRetry) throw new BadRequestException('本题已经判定，请继续下一词或选择再试一次')
    const entry = task.entry
    const state = await this.prisma.vocabularyLearningState.upsert({ where: { learnerId_entryId: { learnerId, entryId: entry.id } }, create: { learnerId, entryId: entry.id }, update: {} })
    const judgement = await this.judge(entry, direction, answer)
    const previousDirection = await this.prisma.vocabularyDirectionState.findUnique({ where: { learnerId_entryId_direction: { learnerId, entryId: entry.id, direction } } })
    const priorVerdict = task.verdict as VocabularyVerdict | 'revealed' | undefined
    const hintAdjustedVerdict = hintUsed && judgement.verdict === 'correct' ? 'partial' : judgement.verdict
    const schedulingVerdict = isRetry && hintAdjustedVerdict === 'correct' && priorVerdict && priorVerdict !== 'correct' ? 'incorrect' : hintAdjustedVerdict
    const scheduled = scheduleVocabularyReview(previousDirection ?? state, schedulingVerdict, new Date())
    const done = direction === 'english_to_chinese' ? { firstDirectionDone: judgement.verdict === 'correct' || state.firstDirectionDone } : { reverseDirectionDone: judgement.verdict === 'correct' || state.reverseDirectionDone }
    let updated: any
    try {
      updated = await this.prisma.$transaction(async (tx: any) => {
        await tx.vocabularyAttempt.create({ data: { learnerId, entryId: entry.id, learningStateId: state.id, direction, answer: answer.trim(), verdict: judgement.verdict, judgeSource: judgement.source, isRetry, hintUsed, ...(stableRequestId ? { requestId: stableRequestId } : {}) } })
        await tx.vocabularyDirectionState.upsert({ where: { learnerId_entryId_direction: { learnerId, entryId: entry.id, direction } }, create: { learnerId, entryId: entry.id, direction, ...scheduled, lastAnsweredAt: new Date() }, update: { ...scheduled, lastAnsweredAt: new Date() } })
        await tx.vocabularyLearningRoundTask.update({ where: { id: task.id }, data: { status: 'answered', verdict: judgement.verdict } })
        return tx.vocabularyLearningState.update({ where: { id: state.id }, data: { ...this.summarySchedule(state, scheduled), ...done, lastAnsweredAt: new Date() } })
      })
    } catch (error: any) {
      if (stableRequestId && error?.code === 'P2002') {
        const priorAttempt = await this.prisma.vocabularyAttempt.findUnique({ where: { learnerId_requestId: { learnerId, requestId: stableRequestId } }, include: { entry: true } })
        if (priorAttempt) return this.answerResult(priorAttempt.entry, priorAttempt.direction, priorAttempt.verdict, undefined, false)
      }
      throw error
    }
    await this.touchStudySession(learnerId, task.roundId)
    return this.answerResult(entry, direction, judgement.verdict, updated.dueAt, updated.firstDirectionDone && updated.reverseDirectionDone)
  }

  async revealRoundTask(learnerId: number, taskId: string, hintUsed = false) {
    const task = await this.currentRoundTask(learnerId, taskId)
    await this.requireActiveStudySession(learnerId, task.roundId)
    if (task.status === 'answered') {
      if (task.verdict === 'revealed') return this.answerResult(task.entry, task.direction, 'revealed', undefined, false)
      throw new BadRequestException('本题已经判定，请继续下一词或选择再试一次')
    }
    const state = await this.prisma.vocabularyLearningState.upsert({ where: { learnerId_entryId: { learnerId, entryId: task.entryId } }, create: { learnerId, entryId: task.entryId }, update: {} })
    const scheduled = scheduleVocabularyReview(state, 'incorrect', new Date())
    await this.prisma.$transaction(async (tx: any) => {
      await tx.vocabularyAttempt.create({ data: { learnerId, entryId: task.entryId, learningStateId: state.id, direction: task.direction, answer: '[查看答案]', verdict: 'revealed', judgeSource: 'rules', isRetry: false, hintUsed } })
      await tx.vocabularyDirectionState.upsert({ where: { learnerId_entryId_direction: { learnerId, entryId: task.entryId, direction: task.direction } }, create: { learnerId, entryId: task.entryId, direction: task.direction, ...scheduled, lastAnsweredAt: new Date() }, update: { ...scheduled, lastAnsweredAt: new Date() } })
      await tx.vocabularyLearningRoundTask.update({ where: { id: task.id }, data: { status: 'answered', verdict: 'revealed' } })
      await tx.vocabularyLearningState.update({ where: { id: state.id }, data: { ...this.summarySchedule(state, scheduled), lastAnsweredAt: new Date() } })
    })
    await this.touchStudySession(learnerId, task.roundId)
    return this.answerResult(task.entry, task.direction, 'revealed', scheduled.dueAt, false)
  }

  async pause(learnerId: number, scope: Scope) {
    const result = await this.prisma.vocabularyDirectionState.updateMany({ where: { learnerId, entry: this.studentFacingContent(scope), dueAt: { lte: new Date() } }, data: { pausedAt: new Date() } })
    const round = await this.activeRound(learnerId, scope)
    await this.expireInactiveStudySessions(learnerId)
    if (round) {
      const now = new Date()
      await this.prisma.vocabularyStudySession.updateMany({ where: { learnerId, roundId: round.id, status: 'active' }, data: { status: 'paused', endReason: 'paused', endedAt: now, lastActivityAt: now } })
    }
    return { pausedCount: result.count }
  }
  async resume(learnerId: number, scope: Scope) {
    const result = await this.prisma.vocabularyDirectionState.updateMany({ where: { learnerId, entry: this.studentFacingContent(scope), pausedAt: { not: null } }, data: { pausedAt: null } })
    const round = await this.activeRound(learnerId, scope)
    if (round) await this.beginStudySession(learnerId, round, round.dailyNewWordQuota)
    return { resumedCount: result.count }
  }
  async saveAudioFeedback(learnerId: number, entryId: string, rating: 'satisfied' | 'unsatisfied', reason?: string, detail?: string) { if (rating === 'unsatisfied' && !['pronunciation_incorrect', 'audio_unclear', 'other'].includes(reason || '')) throw new BadRequestException('不满意请说明读音问题'); return this.prisma.vocabularyAudioFeedback.upsert({ where: { learnerId_entryId: { learnerId, entryId } }, create: { learnerId, entryId, rating, reason, detail }, update: { rating, reason, detail, createdAt: new Date() } }) }
  async parentSummary(learnerId: number) {
    const now = new Date()
    const recentStart = shanghaiDate(new Date(now.getTime() - 6 * 24 * 3600_000))
    const timingStart = shanghaiDate(new Date(now.getTime() - 27 * 24 * 3600_000))
    const [due, attempts, states, completedTasks, sessions] = await Promise.all([
      this.prisma.vocabularyDirectionState.count({ where: { learnerId, pausedAt: null, dueAt: { lte: now } } }),
      this.prisma.vocabularyAttempt.groupBy({ by: ['verdict'], where: { learnerId, createdAt: { gte: shanghaiDayStart(now) } }, _count: { _all: true } }),
      this.prisma.vocabularyDirectionState.findMany({ where: { learnerId, dueAt: { gt: now, lte: new Date(now.getTime() + 48 * 3600_000) }, pausedAt: null }, take: 5, include: { entry: { select: { word: true, meaning: true } } }, orderBy: { dueAt: 'asc' } }),
      this.prisma.vocabularyLearningRoundTask.findMany({ where: { round: { learnerId }, status: 'advanced', completedAt: { gte: shanghaiDayStart(new Date(now.getTime() - 6 * 24 * 3600_000)) } }, select: { entryId: true, kind: true, completedAt: true } }),
      this.prisma.vocabularyStudySession.findMany({ where: { learnerId, localDate: { gte: timingStart } }, select: { localDate: true, status: true, startedAt: true } }),
    ])
    const daily = new Map<string, { newEntryIds: Set<string>; reviewEntryIds: Set<string> }>()
    for (const task of completedTasks) {
      const date = shanghaiDate(task.completedAt)
      if (date < recentStart) continue
      const item = daily.get(date) ?? { newEntryIds: new Set(), reviewEntryIds: new Set() }
      if (task.kind === 'new') item.newEntryIds.add(task.entryId)
      else item.reviewEntryIds.add(task.entryId)
      daily.set(date, item)
    }
    const recentDays = Array.from({ length: 7 }, (_, index) => shanghaiDate(new Date(now.getTime() - (6 - index) * 24 * 3600_000))).map(localDate => {
      const item = daily.get(localDate) ?? { newEntryIds: new Set(), reviewEntryIds: new Set() }
      return { localDate, newWordCount: item.newEntryIds.size, reviewWordCount: item.reviewEntryIds.size, completedWordCount: new Set([...item.newEntryIds, ...item.reviewEntryIds]).size }
    })
    const todaySummary = recentDays.at(-1)!
    return { today: { dueReviewCount: due, answerDistribution: Object.fromEntries(attempts.map((item: any) => [item.verdict, item._count._all])), ...todaySummary }, recentDays, timing: this.timingRecommendation(sessions), nextTwoDays: states.map((state: any) => ({ word: state.entry.word, meaning: state.entry.meaning, dueAt: state.dueAt })), privacyBoundary: '不展示学生原始作答、聊天内容、音频记录或完整 AI 判语。' }
  }

  async todayTiming(learnerId: number) {
    const now = new Date()
    const sessions = await this.prisma.vocabularyStudySession.findMany({ where: { learnerId, localDate: { gte: shanghaiDate(new Date(now.getTime() - 27 * 24 * 3600_000)) } }, select: { localDate: true, status: true, startedAt: true } })
    const timing = this.timingRecommendation(sessions)
    const currentHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', hourCycle: 'h23' }).format(now))
    const suggestedHour = timing.status === 'ready' ? Number(timing.recommendedWindow.slice(0, 2)) : undefined
    return { timing, isRecommendedNow: suggestedHour !== undefined && currentHour >= suggestedHour && currentHour < suggestedHour + 2 }
  }

  private async buildRoundPlan(learnerId: number, requestedScope: Scope, requestedNewWordQuota?: number): Promise<any> {
    const newWordQuota = this.newWordQuota(requestedNewWordQuota)
    const content = this.studentFacingContent({ grade: requestedScope.grade, edition: requestedScope.edition, volume: requestedScope.volume })
    const entries = await this.prisma.vocabularyEntry.findMany({ where: content, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] })
    if (!entries.length) return { status: 'empty' as const, message: '该教材范围还没有可学习的英音词汇。' }
    const entryIds = entries.map((entry: any) => entry.id)
    const [states, dueDirections] = await Promise.all([
      this.prisma.vocabularyLearningState.findMany({ where: { learnerId, entryId: { in: entryIds } } }),
      this.prisma.vocabularyDirectionState.findMany({ where: { learnerId, dueAt: { lte: new Date() }, pausedAt: null, entry: content }, include: { entry: true }, orderBy: { dueAt: 'asc' } }),
    ])
    const stateByEntry = new Map<string, any>(states.map((state: any) => [state.entryId, state]))
    const lessons = this.lessons(entries, stateByEntry)
    const current = lessons.find(lesson => !lesson.completed)
    if (!current) return { status: 'complete' as const, message: '当前教材范围的课时首学已经完成，后续按复习计划继续。' }
    const requested = requestedScope.unitCode ? lessons.find(lesson => lesson.code === requestedScope.unitCode) : current
    if (!requested) throw new BadRequestException('课时不存在')
    if (requested.locked) return { status: 'locked' as const, message: `请先完成 ${current.title}，再学习 ${requested.title}。` }
    if (requested.code !== current.code) return { status: 'complete' as const, message: `${requested.title} 的首学已经完成，等待到期复习。` }

    const dueTasks: any[] = []
    const dueEntryIds = new Set<string>()
    for (const state of dueDirections) {
      if (dueTasks.length === MAX_DAILY_REVIEW_TASKS || dueEntryIds.has(state.entryId)) continue
      dueTasks.push({ entryId: state.entryId, direction: state.direction as Direction, kind: 'review' as const, entry: state.entry })
      dueEntryIds.add(state.entryId)
    }
    const currentEntries = entries.filter((entry: any) => entry.unitCode === current.code)
    const today = shanghaiDayStart(new Date())
    const todayNewWordCount = currentEntries.filter((entry: any) => stateByEntry.get(entry.id)?.createdAt && stateByEntry.get(entry.id).createdAt >= today).length
    const remainingNewWordCount = Math.max(0, newWordQuota - todayNewWordCount)
    const deferredReverseTasks = currentEntries
      .filter((entry: any) => {
        const state = stateByEntry.get(entry.id)
        return state?.firstDirectionDone && !state?.reverseDirectionDone && state.createdAt < today
      })
      .map((entry: any) => ({ entryId: entry.id, direction: 'chinese_to_english' as const, kind: 'review' as const, entry }))
      .filter(task => !dueEntryIds.has(task.entryId))
      .slice(0, Math.max(0, MAX_DAILY_REVIEW_TASKS - dueTasks.length))
    const reviewTasks = [...dueTasks, ...deferredReverseTasks]
    const newTasks = currentEntries
      .filter((entry: any) => {
        const state = stateByEntry.get(entry.id)
        return !state || (!state.firstDirectionDone && !state.reverseDirectionDone && !state.lastAnsweredAt)
      })
      .filter((entry: any) => !dueEntryIds.has(entry.id))
      .slice(0, remainingNewWordCount)
      .map((entry: any) => ({ entryId: entry.id, direction: 'english_to_chinese' as const, kind: 'new' as const, entry }))
    if (!reviewTasks.length && !newTasks.length && remainingNewWordCount === 0) return { status: 'daily_complete' as const, message: '今天的新词已经完成，明天再继续。' }
    return { scope: { grade: requestedScope.grade, edition: requestedScope.edition, volume: requestedScope.volume, unitCode: current.code }, lesson: current, dueTasks: reviewTasks, newTasks, tasks: [...reviewTasks, ...newTasks], newWordQuota }
  }

  private async activeRound(learnerId: number, scope: Scope, expectedRoundId?: string) {
    return this.prisma.vocabularyLearningRound.findFirst({
      where: { ...(expectedRoundId ? { id: expectedRoundId } : {}), learnerId, grade: scope.grade, edition: scope.edition, volume: scope.volume, unitCode: scope.unitCode, status: 'active' },
      include: { tasks: { include: { entry: true }, orderBy: { position: 'asc' } } }, orderBy: { createdAt: 'desc' },
    })
  }

  private async beginStudySession(learnerId: number, round: any, newWordQuota: number) {
    const now = new Date()
    await this.expireInactiveStudySessions(learnerId, now)
    await this.prisma.vocabularyStudySession.updateMany({ where: { learnerId, roundId: { not: round.id }, status: 'active' }, data: { status: 'interrupted', endReason: 'switched', endedAt: now, lastActivityAt: now } })
    const active = await this.prisma.vocabularyStudySession.findFirst({ where: { learnerId, roundId: round.id, status: 'active' }, orderBy: { createdAt: 'desc' } })
    if (!active) await this.prisma.vocabularyStudySession.create({ data: { learnerId, roundId: round.id, localDate: shanghaiDate(now), timeZone: 'Asia/Shanghai', status: 'active', newWordQuota } })
  }

  private async expireInactiveStudySessions(learnerId: number, now = new Date()) {
    await this.prisma.vocabularyStudySession.updateMany({ where: { learnerId, status: 'active', lastActivityAt: { lte: new Date(now.getTime() - 10 * 60_000) } }, data: { status: 'interrupted', endReason: 'inactive', endedAt: now } })
  }

  private async requireActiveStudySession(learnerId: number, roundId: string) {
    await this.expireInactiveStudySessions(learnerId)
    const active = await this.prisma.vocabularyStudySession.findFirst({ where: { learnerId, roundId, status: 'active' }, orderBy: { createdAt: 'desc' } })
    if (!active) throw new BadRequestException('学习已中断，请点击继续学习后再作答')
  }

  private async touchStudySession(learnerId: number, roundId: string) {
    await this.prisma.vocabularyStudySession.updateMany({ where: { learnerId, roundId, status: 'active' }, data: { lastActivityAt: new Date() } })
  }

  private async finishStudySession(learnerId: number, roundId: string, status: 'completed') {
    const now = new Date()
    await this.prisma.vocabularyStudySession.updateMany({ where: { learnerId, roundId, status: 'active' }, data: { status, endReason: status, endedAt: now, lastActivityAt: now } })
  }

  private timingRecommendation(sessions: Array<{ localDate: string; status: string; startedAt: Date }>) {
    const effectiveSessions = sessions.filter(session => session.status === 'completed' || session.status === 'paused')
    const activeDayCount = new Set(effectiveSessions.map(session => session.localDate)).size
    const observedDates = effectiveSessions.map(session => session.localDate).sort()
    const observedDayCount = observedDates.length ? calendarDayDistance(observedDates[0], observedDates.at(-1)!) + 1 : 0
    if (activeDayCount < 14 || observedDayCount < 28) return { status: 'collecting' as const, activeDayCount, observedDayCount, requiredActiveDays: 14, requiredObservedDays: 28 }
    const buckets = new Map<number, { total: number; completed: number }>()
    for (const session of effectiveSessions) {
      const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', hourCycle: 'h23' }).format(session.startedAt))
      const bucket = Math.floor(hour / 2) * 2
      const item = buckets.get(bucket) ?? { total: 0, completed: 0 }
      item.total += 1
      if (session.status === 'completed') item.completed += 1
      buckets.set(bucket, item)
    }
    const eligible = [...buckets.entries()].filter(([, item]) => item.total >= 3)
    if (!eligible.length) return { status: 'collecting' as const, activeDayCount, observedDayCount, requiredActiveDays: 14, requiredObservedDays: 28 }
    eligible.sort(([, left], [, right]) => right.completed / right.total - left.completed / left.total || right.total - left.total)
    const [hour, evidence] = eligible[0]
    return { status: 'ready' as const, activeDayCount, observedDayCount, sampleCount: evidence.total, recommendedWindow: `${String(hour).padStart(2, '0')}:00–${String(hour + 2).padStart(2, '0')}:00` }
  }

  private async adjustActiveRound(learnerId: number, round: any, quota: number) {
    if (this.isLegacyRound(round)) {
      if (round.dailyNewWordQuota !== quota) await this.prisma.vocabularyLearningRound.update({ where: { id: round.id }, data: { dailyNewWordQuota: quota } })
      return
    }
    const newTasks = (round.tasks as RoundTask[]).filter(task => task.kind === 'new')
    const completedNewCount = new Set(newTasks.filter(task => task.status !== 'pending').map(task => task.entryId)).size
    if (quota < completedNewCount) throw new BadRequestException('今日新词数量不能低于已经完成的新词数')

    if (quota < newTasks.length) {
      const keepIds = new Set(newTasks.filter(task => task.status !== 'pending').map(task => task.id))
      for (const task of newTasks) {
        if (keepIds.size >= quota) break
        keepIds.add(task.id)
      }
      const removable = newTasks.filter(task => task.status === 'pending' && !keepIds.has(task.id)).map(task => task.id)
      if (removable.length) await this.prisma.vocabularyLearningRoundTask.deleteMany({ where: { id: { in: removable } } })
    }
    if (quota > newTasks.length) await this.appendNewTasks(learnerId, round, quota - newTasks.length)
    if (round.dailyNewWordQuota !== quota) await this.prisma.vocabularyLearningRound.update({ where: { id: round.id }, data: { dailyNewWordQuota: quota } })
  }

  private async appendNewTasks(learnerId: number, round: any, count: number) {
    const entries = await this.prisma.vocabularyEntry.findMany({ where: this.studentFacingContent(this.roundScope(round)), orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] })
    const states = await this.prisma.vocabularyLearningState.findMany({ where: { learnerId, entryId: { in: entries.map((entry: any) => entry.id) } } })
    const stateByEntry = new Map<string, any>(states.map((state: any) => [state.entryId, state]))
    const usedEntryIds = new Set((round.tasks as RoundTask[]).map(task => task.entryId))
    const candidates = entries
      .filter((entry: any) => entry.unitCode === round.unitCode)
      .filter((entry: any) => !usedEntryIds.has(entry.id))
      .filter((entry: any) => {
        const state = stateByEntry.get(entry.id)
        return !state || (!state.firstDirectionDone && !state.reverseDirectionDone && !state.lastAnsweredAt)
      })
      .slice(0, count)
    if (!candidates.length) return
    const firstPosition = Math.max(0, ...(round.tasks as RoundTask[]).map(task => task.position))
    await this.prisma.vocabularyLearningRoundTask.createMany({ data: candidates.map((entry: any, index: number) => ({ roundId: round.id, entryId: entry.id, direction: 'english_to_chinese', kind: 'new', position: firstPosition + index + 1 })) })
    for (const entry of candidates) await this.prisma.vocabularyLearningState.upsert({ where: { learnerId_entryId: { learnerId, entryId: entry.id } }, create: { learnerId, entryId: entry.id }, update: {} })
  }

  private async currentRoundTask(learnerId: number, taskId: string): Promise<RoundTask> {
    const task = await this.prisma.vocabularyLearningRoundTask.findFirst({ where: { id: taskId, status: { not: 'advanced' }, round: { learnerId, status: 'active' } }, include: { entry: true, round: true } })
    if (!task) throw new BadRequestException('当前题已失效，请重新加载')
    return task
  }

  private card(task: RoundTask, round: any, totalTaskCount = round.tasks.length) {
    const taskIndex = round.tasks.findIndex((item: RoundTask) => item.id === task.id)
    const completed = this.isLegacyRound(round) ? this.completedToday(round) : round.tasks.filter((item: RoundTask) => item.status === 'advanced').length
    const result = task.status === 'answered' && task.verdict ? this.answerResult(task.entry, task.direction, task.verdict, undefined, false) : undefined
    const contextPrompt = task.direction === 'chinese_to_english' ? this.clozeExample(task.entry.example, task.entry.word) : undefined
    return {
      status: 'ready' as const, roundId: round.id, taskId: task.id, mode: task.kind, entryId: task.entryId,
      lesson: { code: task.entry.unitCode, title: task.entry.unitTitle, order: task.entry.sortOrder },
      prompt: task.direction === 'english_to_chinese' ? task.entry.word : task.entry.meaning, direction: task.direction,
      word: task.entry.word, meaning: task.entry.meaning, ipa: task.entry.phonetic, audioRef: task.entry.wordAudioRef,
      ...(contextPrompt ? { contextPrompt, ...(task.entry.contextHintZh ? { contextHintZh: task.entry.contextHintZh } : {}) } : {}),
      progress: { completedTaskCount: completed, currentTaskNumber: this.isLegacyRound(round) ? completed + 1 : Math.min(taskIndex + 1, totalTaskCount), totalTaskCount, dueReviewCount: round.tasks.filter((item: RoundTask) => item.kind === 'review').length, newWordCount: new Set(round.tasks.filter((item: RoundTask) => item.kind === 'new').map((item: RoundTask) => item.entryId)).size, newWordQuota: round.dailyNewWordQuota, newWordCompletedCount: new Set(round.tasks.filter((item: RoundTask) => item.kind === 'new' && item.status !== 'pending').map((item: RoundTask) => item.entryId)).size, currentTaskStarted: task.status !== 'pending' },
      ...(result ? { result } : {}),
    }
  }

  private answerResult(entry: any, direction: Direction, verdict: VocabularyVerdict | 'revealed', nextDueAt?: Date, lessonFirstStudyComplete = false) {
    return { verdict, correctAnswer: direction === 'chinese_to_english' ? entry.word : entry.meaning, ipa: entry.phonetic, audioRef: entry.wordAudioRef, ...(nextDueAt ? { nextDueAt } : {}), lessonFirstStudyComplete }
  }

  private clozeExample(example: string | null | undefined, word: string) {
    if (!example?.trim() || !word?.trim()) return undefined
    const escaped = word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const prompt = example.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '____')
    return prompt === example ? undefined : prompt
  }

  private summarySchedule(_current: any, scheduled: any) { return { state: scheduled.state, correctStreak: scheduled.correctStreak, intervalDays: scheduled.intervalDays, dueAt: scheduled.dueAt } }
  private roundScope(round: any): Scope { return { grade: round.grade, edition: round.edition, volume: round.volume, unitCode: round.unitCode } }
  private async roundSummary(learnerId: number, round: any) {
    const tasks = round.tasks as RoundTask[]
    const advanced = tasks.filter(task => task.status === 'advanced')
    return { round: { completedTaskCount: advanced.length, totalTaskCount: tasks.length, completedWordCount: new Set(advanced.map(task => task.entryId)).size, needsReviewWordCount: new Set(tasks.filter(task => task.verdict && task.verdict !== 'correct').map(task => task.entryId)).size }, lessonFirstStudyComplete: await this.lessonFirstStudyComplete(learnerId, round) }
  }
  private async lessonFirstStudyComplete(learnerId: number, round: any) {
    const entries = await this.prisma.vocabularyEntry.findMany({ where: this.studentFacingContent(this.roundScope(round)), select: { id: true } })
    const states = await this.prisma.vocabularyLearningState.findMany({ where: { learnerId, entryId: { in: entries.map((entry: any) => entry.id) } } })
    return entries.every((entry: any) => this.isComplete(states.find((state: any) => state.entryId === entry.id)))
  }
  private lessons(entries: any[], stateByEntry: Map<string, any>) {
    const grouped = new Map<string, any[]>()
    for (const entry of entries) grouped.set(entry.unitCode, [...(grouped.get(entry.unitCode) ?? []), entry])
    const lessons = [...grouped.values()].map(group => ({ code: group[0].unitCode, title: group[0].unitTitle, order: Math.min(...group.map(entry => entry.sortOrder)), completed: group.every(entry => this.isComplete(stateByEntry.get(entry.id))) })).sort((left, right) => left.order - right.order)
    const firstIncomplete = lessons.findIndex(lesson => !lesson.completed)
    return lessons.map((lesson, index) => ({ ...lesson, locked: firstIncomplete >= 0 && index > firstIncomplete }))
  }
  private isComplete(state: any) { return Boolean(state?.firstDirectionDone && state?.reverseDirectionDone) }
  private newWordQuota(value?: number) { return value === undefined ? DEFAULT_DAILY_NEW_WORD_QUOTA : DAILY_NEW_WORD_QUOTAS.has(value) ? value : (() => { throw new BadRequestException('今日新词数量请选择 5、8 或 10') })() }
  private isLegacyRound(round: any) { return round.tasks.length > MAX_DAILY_REVIEW_TASKS + MAX_DAILY_NEW_WORD_QUOTA || new Set(round.tasks.map((task: RoundTask) => task.entryId)).size !== round.tasks.length }
  private completedToday(round: any) { const today = shanghaiDayStart(new Date()); return round.tasks.filter((item: RoundTask & { completedAt?: Date }) => item.status === 'advanced' && item.completedAt && new Date(item.completedAt) >= today).length }
  private legacyRoundSummary(round: any) { const completed = this.completedToday(round); return { completedTaskCount: completed, totalTaskCount: this.dailyTaskLimit(round), completedWordCount: completed, needsReviewWordCount: 0 } }
  private dailyTaskLimit(round: any, requestedNewWordQuota?: number) { return this.isLegacyRound(round) ? this.newWordQuota(requestedNewWordQuota ?? round.dailyNewWordQuota) : round.tasks.length }
  private studentFacingContent(scope: Partial<Scope> = {}) { return { status: 'published', wordAudioRef: { not: null }, ...scope, NOT: LOCAL_DEMO_SCOPE } }
  private async ensureEntryUnlocked(learnerId: number, entry: any) {
    const entries = await this.prisma.vocabularyEntry.findMany({ where: this.studentFacingContent({ grade: entry.grade, edition: entry.edition, volume: entry.volume }), orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] })
    const states = await this.prisma.vocabularyLearningState.findMany({ where: { learnerId, entryId: { in: entries.map((item: any) => item.id) } } })
    const stateByEntry = new Map<string, any>(states.map((state: any) => [state.entryId, state]))
    const lessons = this.lessons(entries, stateByEntry)
    const current = lessons.find(lesson => !lesson.completed)
    const requested = lessons.find(lesson => lesson.code === entry.unitCode)
    if (current && requested?.locked) throw new BadRequestException(`请先完成 ${current.title}，再学习 ${requested.title}`)
  }
  private async judge(entry: any, direction: 'english_to_chinese' | 'chinese_to_english', answer: string): Promise<{ verdict: VocabularyVerdict; source: 'rules' | 'ai_coach' | 'unavailable' }> {
    if (direction === 'chinese_to_english') return { verdict: [entry.word, ...entry.acceptedEnglish].map(normalizeEnglishAnswer).includes(normalizeEnglishAnswer(answer)) ? 'correct' : 'incorrect', source: 'rules' }
    const answers = chineseAnswerCandidates(entry.meaning, entry.acceptedChinese); const normalized = normalizeChineseAnswer(answer)
    if (answers.includes(normalized)) return { verdict: 'correct', source: 'rules' }
    try { const result = await this.chat.complete({ modelAlias: process.env.VOCABULARY_SEMANTIC_JUDGE_MODEL_ALIAS || 'vocabulary_semantic_judge', temperature: 0, maxTokens: 24, messages: [{ role: 'system', content: '你只判别学生中文释义是否等价于目标词义。只输出 JSON：{"verdict":"correct|partial|incorrect"}。不解释。' }, { role: 'user', content: JSON.stringify({ word: entry.word, canonicalMeaning: entry.meaning, acceptedMeanings: entry.acceptedChinese, studentAnswer: answer.trim() }) }] }); const verdict = JSON.parse(result.content)?.verdict; if (['correct', 'partial', 'incorrect'].includes(verdict)) return { verdict, source: 'ai_coach' } } catch { /* fail closed */ }
    return { verdict: 'uncertain', source: 'unavailable' }
  }
  private validateImport(entry: ImportEntry) { const required = ['grade', 'edition', 'volume', 'unitCode', 'unitTitle', 'word', 'meaning'] as const; for (const key of required) if (!entry?.[key]?.trim()) throw new BadRequestException(`导入行缺少 ${key}`); if (!Number.isInteger(entry.sortOrder) || entry.sortOrder < 0) throw new BadRequestException('sortOrder 必须是非负整数'); const exampleTranslation = entry.exampleTranslation?.trim() || null; return { ...entry, grade: entry.grade.trim(), edition: entry.edition.trim(), volume: entry.volume.trim(), unitCode: entry.unitCode.trim(), unitTitle: entry.unitTitle.trim(), word: entry.word.trim(), meaning: entry.meaning.trim(), partOfSpeech: entry.partOfSpeech?.trim() || 'unknown', phonetic: entry.phonetic?.trim() || null, example: entry.example?.trim() || entry.word.trim(), exampleTranslation, contextHintZh: entry.contextHintZh?.trim() || exampleTranslation, acceptedEnglish: entry.acceptedEnglish?.map(v => v.trim()).filter(Boolean) ?? [], acceptedChinese: entry.acceptedChinese?.map(v => v.trim()).filter(Boolean) ?? [], sourceNote: entry.sourceNote?.trim() || '管理员导入' } }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
  private adminEntry(entry: any) { return { id: entry.id, word: entry.word, meaning: entry.meaning, lesson: `${entry.unitTitle}（顺序 ${entry.sortOrder}）`, status: entry.status, version: entry.version, audioState: entry.wordAudioRef ? 'ready' : 'pending', ipa: entry.phonetic, audioRef: entry.wordAudioRef } }
}

function shanghaiDate(now = new Date()) { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now) }
function shanghaiDayStart(now = new Date()) { return new Date(`${shanghaiDate(now)}T00:00:00+08:00`) }
function calendarDayDistance(start: string, end: string) { return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) }
