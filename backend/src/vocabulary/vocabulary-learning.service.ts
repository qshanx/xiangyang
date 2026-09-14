import { BadRequestException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { CHAT_COMPLETION_PORT, type ChatCompletionPort } from '../learning-core/ports/chat-completion.port'
import { normalizeChineseAnswer, normalizeEnglishAnswer, scheduleVocabularyReview, type VocabularyVerdict } from './vocabulary-scheduler'

type Scope = { grade: string; edition: string; volume: string; unitCode?: string }
type ImportEntry = Scope & { unitCode: string; unitTitle: string; sortOrder: number; word: string; meaning: string; partOfSpeech?: string; phonetic?: string; example?: string; exampleTranslation?: string; acceptedEnglish?: string[]; acceptedChinese?: string[]; sourceNote?: string }

@Injectable()
export class VocabularyLearningService {
  constructor(private readonly prisma: any, @Inject(CHAT_COMPLETION_PORT) private readonly chat: ChatCompletionPort) {}

  async listPublishedScopes(learnerId?: number) {
    const rows = await this.prisma.vocabularyEntry.findMany({ where: { status: 'published', wordAudioRef: { not: null } }, select: { id: true, grade: true, edition: true, volume: true, unitCode: true, unitTitle: true, sortOrder: true }, orderBy: [{ sortOrder: 'asc' }] })
    const states = learnerId === undefined ? [] : await this.prisma.vocabularyLearningState.findMany({ where: { learnerId, entryId: { in: rows.map((row: any) => row.id) } } })
    const stateByEntry = new Map<string, any>(states.map((state: any) => [state.entryId, state]))
    const scopes = new Map<string, { grade: string; edition: string; volume: string; entries: any[] }>()
    for (const row of rows) {
      const key = `${row.grade}\u0000${row.edition}\u0000${row.volume}`
      const scope: { grade: string; edition: string; volume: string; entries: any[] } = scopes.get(key) ?? { grade: row.grade, edition: row.edition, volume: row.volume, entries: [] }
      scope.entries.push(row)
      scopes.set(key, scope)
    }
    return [...scopes.values()].map(scope => ({ grade: scope.grade, edition: scope.edition, volume: scope.volume, lessons: this.lessons(scope.entries, stateByEntry) }))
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

  async nextForLearner(learnerId: number, scope: Scope, skipEntryId?: string) {
    const now = new Date()
    const content = { status: 'published', wordAudioRef: { not: null }, grade: scope.grade, edition: scope.edition, volume: scope.volume }
    const due = await this.prisma.vocabularyLearningState.findFirst({ where: { learnerId, pausedAt: null, dueAt: { lte: now }, entry: content }, include: { entry: true }, orderBy: { dueAt: 'asc' } })
    if (due) return this.card(due.entry, due, 'review')
    const entries = await this.prisma.vocabularyEntry.findMany({ where: content, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] })
    if (!entries.length) return { status: 'empty' as const, message: '该教材范围还没有可学习的英音词汇。' }
    const states = await this.prisma.vocabularyLearningState.findMany({ where: { learnerId, entryId: { in: entries.map((entry: any) => entry.id) } } })
    const stateByEntry = new Map<string, any>(states.map((state: any) => [state.entryId, state]))
    const lessons = this.lessons(entries, stateByEntry)
    const current = lessons.find(lesson => !lesson.completed)
    if (!current) return { status: 'complete' as const, message: '当前教材范围的课时首学已经完成，后续按复习计划继续。' }
    if (scope.unitCode && scope.unitCode !== current.code) {
      const requested = lessons.find(lesson => lesson.code === scope.unitCode)
      if (!requested) throw new BadRequestException('课时不存在')
      if (requested.locked) return { status: 'locked' as const, message: `请先完成 ${current.title}，再学习 ${requested.title}。` }
      return { status: 'complete' as const, message: `${requested.title} 的首学已经完成，等待到期复习。` }
    }
    const entry = entries.find((item: any) => item.unitCode === current.code && item.id !== skipEntryId && !this.isComplete(stateByEntry.get(item.id)))
    if (!entry) return { status: 'pending' as const, message: '本课时剩余词汇还需要再想一想，点击“马上再试一次”继续作答。' }
    const state = stateByEntry.get(entry.id) ?? await this.prisma.vocabularyLearningState.create({ data: { learnerId, entryId: entry.id } })
    return this.card(entry, state, 'new')
  }

  async answer(learnerId: number, entryId: string, direction: 'english_to_chinese' | 'chinese_to_english', answer: string, isRetry = false) {
    if (!answer?.trim() || answer.length > 500) throw new BadRequestException('请填写答案')
    const entry = await this.prisma.vocabularyEntry.findFirst({ where: { id: entryId, status: 'published', wordAudioRef: { not: null } } })
    if (!entry) throw new BadRequestException('词条不可学习')
    await this.ensureEntryUnlocked(learnerId, entry)
    const state = await this.prisma.vocabularyLearningState.upsert({ where: { learnerId_entryId: { learnerId, entryId } }, create: { learnerId, entryId }, update: {} })
    const judgement = await this.judge(entry, direction, answer)
    const scheduled = scheduleVocabularyReview(state, judgement.verdict, new Date())
    const done = direction === 'english_to_chinese' ? { firstDirectionDone: judgement.verdict === 'correct' || state.firstDirectionDone } : { reverseDirectionDone: judgement.verdict === 'correct' || state.reverseDirectionDone }
    const updated = await this.prisma.$transaction(async (tx: any) => {
      await tx.vocabularyAttempt.create({ data: { learnerId, entryId, learningStateId: state.id, direction, answer: answer.trim(), verdict: judgement.verdict, judgeSource: judgement.source, isRetry } })
      return tx.vocabularyLearningState.update({ where: { id: state.id }, data: { ...scheduled, ...done, lastAnsweredAt: new Date() } })
    })
    return { verdict: judgement.verdict, correctAnswer: direction === 'chinese_to_english' ? entry.word : entry.meaning, ipa: entry.phonetic, audioRef: entry.wordAudioRef, nextDueAt: updated.dueAt, lessonFirstStudyComplete: updated.firstDirectionDone && updated.reverseDirectionDone }
  }

  async pause(learnerId: number, scope: Scope) { const result = await this.prisma.vocabularyLearningState.updateMany({ where: { learnerId, entry: { status: 'published', grade: scope.grade, edition: scope.edition, volume: scope.volume }, dueAt: { lte: new Date() } }, data: { pausedAt: new Date() } }); return { pausedCount: result.count } }
  async resume(learnerId: number, scope: Scope) { const result = await this.prisma.vocabularyLearningState.updateMany({ where: { learnerId, entry: { status: 'published', grade: scope.grade, edition: scope.edition, volume: scope.volume }, pausedAt: { not: null } }, data: { pausedAt: null } }); return { resumedCount: result.count } }
  async saveAudioFeedback(learnerId: number, entryId: string, rating: 'satisfied' | 'unsatisfied', reason?: string, detail?: string) { if (rating === 'unsatisfied' && !['pronunciation_incorrect', 'audio_unclear', 'other'].includes(reason || '')) throw new BadRequestException('不满意请说明读音问题'); return this.prisma.vocabularyAudioFeedback.upsert({ where: { learnerId_entryId: { learnerId, entryId } }, create: { learnerId, entryId, rating, reason, detail }, update: { rating, reason, detail, createdAt: new Date() } }) }
  async parentSummary(learnerId: number) { const now = new Date(); const [due, attempts, states] = await Promise.all([this.prisma.vocabularyLearningState.count({ where: { learnerId, pausedAt: null, dueAt: { lte: now } } }), this.prisma.vocabularyAttempt.groupBy({ by: ['verdict'], where: { learnerId, createdAt: { gte: startOfDay(now) } }, _count: { _all: true } }), this.prisma.vocabularyLearningState.findMany({ where: { learnerId, dueAt: { gt: now, lte: new Date(now.getTime() + 48 * 3600_000) }, pausedAt: null }, take: 5, include: { entry: { select: { word: true, meaning: true } } }, orderBy: { dueAt: 'asc' } })]); return { today: { dueReviewCount: due, answerDistribution: Object.fromEntries(attempts.map((item: any) => [item.verdict, item._count._all])) }, nextTwoDays: states.map((state: any) => ({ word: state.entry.word, meaning: state.entry.meaning, dueAt: state.dueAt })), privacyBoundary: '不展示学生原始作答、聊天内容、音频记录或完整 AI 判语。' } }

  private card(entry: any, state: any, mode: 'new' | 'review') { const direction = !state.firstDirectionDone ? 'english_to_chinese' : !state.reverseDirectionDone ? 'chinese_to_english' : 'english_to_chinese'; return { status: 'ready' as const, mode, entryId: entry.id, lesson: { code: entry.unitCode, title: entry.unitTitle, order: entry.sortOrder }, prompt: direction === 'english_to_chinese' ? entry.word : entry.meaning, direction, word: entry.word, meaning: entry.meaning, ipa: entry.phonetic, audioRef: entry.wordAudioRef, state: state.state } }
  private lessons(entries: any[], stateByEntry: Map<string, any>) {
    const grouped = new Map<string, any[]>()
    for (const entry of entries) grouped.set(entry.unitCode, [...(grouped.get(entry.unitCode) ?? []), entry])
    const lessons = [...grouped.values()].map(group => ({ code: group[0].unitCode, title: group[0].unitTitle, order: Math.min(...group.map(entry => entry.sortOrder)), completed: group.every(entry => this.isComplete(stateByEntry.get(entry.id))) })).sort((left, right) => left.order - right.order)
    const firstIncomplete = lessons.findIndex(lesson => !lesson.completed)
    return lessons.map((lesson, index) => ({ ...lesson, locked: firstIncomplete >= 0 && index > firstIncomplete }))
  }
  private isComplete(state: any) { return Boolean(state?.firstDirectionDone && state?.reverseDirectionDone) }
  private async ensureEntryUnlocked(learnerId: number, entry: any) {
    const entries = await this.prisma.vocabularyEntry.findMany({ where: { status: 'published', wordAudioRef: { not: null }, grade: entry.grade, edition: entry.edition, volume: entry.volume }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] })
    const states = await this.prisma.vocabularyLearningState.findMany({ where: { learnerId, entryId: { in: entries.map((item: any) => item.id) } } })
    const stateByEntry = new Map<string, any>(states.map((state: any) => [state.entryId, state]))
    const lessons = this.lessons(entries, stateByEntry)
    const current = lessons.find(lesson => !lesson.completed)
    const requested = lessons.find(lesson => lesson.code === entry.unitCode)
    if (current && requested?.locked) throw new BadRequestException(`请先完成 ${current.title}，再学习 ${requested.title}`)
  }
  private async judge(entry: any, direction: 'english_to_chinese' | 'chinese_to_english', answer: string): Promise<{ verdict: VocabularyVerdict; source: 'rules' | 'ai_coach' | 'unavailable' }> {
    if (direction === 'chinese_to_english') return { verdict: [entry.word, ...entry.acceptedEnglish].map(normalizeEnglishAnswer).includes(normalizeEnglishAnswer(answer)) ? 'correct' : 'incorrect', source: 'rules' }
    const answers = [entry.meaning, ...entry.acceptedChinese].map(normalizeChineseAnswer); const normalized = normalizeChineseAnswer(answer)
    if (answers.includes(normalized)) return { verdict: 'correct', source: 'rules' }; if (answers.some((value: string) => value.includes(normalized) || normalized.includes(value))) return { verdict: 'partial', source: 'rules' }
    try { const result = await this.chat.complete({ modelAlias: process.env.VOCABULARY_SEMANTIC_JUDGE_MODEL_ALIAS || 'vocabulary_semantic_judge', temperature: 0, maxTokens: 24, messages: [{ role: 'system', content: '你只判别学生中文释义是否等价于目标词义。只输出 JSON：{"verdict":"correct|partial|incorrect"}。不解释。' }, { role: 'user', content: JSON.stringify({ word: entry.word, canonicalMeaning: entry.meaning, acceptedMeanings: entry.acceptedChinese, studentAnswer: answer.trim() }) }] }); const verdict = JSON.parse(result.content)?.verdict; if (['correct', 'partial', 'incorrect'].includes(verdict)) return { verdict, source: 'ai_coach' } } catch { /* fail closed */ }
    return { verdict: 'uncertain', source: 'unavailable' }
  }
  private validateImport(entry: ImportEntry) { const required = ['grade', 'edition', 'volume', 'unitCode', 'unitTitle', 'word', 'meaning'] as const; for (const key of required) if (!entry?.[key]?.trim()) throw new BadRequestException(`导入行缺少 ${key}`); if (!Number.isInteger(entry.sortOrder) || entry.sortOrder < 0) throw new BadRequestException('sortOrder 必须是非负整数'); return { ...entry, grade: entry.grade.trim(), edition: entry.edition.trim(), volume: entry.volume.trim(), unitCode: entry.unitCode.trim(), unitTitle: entry.unitTitle.trim(), word: entry.word.trim(), meaning: entry.meaning.trim(), partOfSpeech: entry.partOfSpeech?.trim() || 'unknown', phonetic: entry.phonetic?.trim() || null, example: entry.example?.trim() || entry.word.trim(), exampleTranslation: entry.exampleTranslation?.trim() || null, acceptedEnglish: entry.acceptedEnglish?.map(v => v.trim()).filter(Boolean) ?? [], acceptedChinese: entry.acceptedChinese?.map(v => v.trim()).filter(Boolean) ?? [], sourceNote: entry.sourceNote?.trim() || '管理员导入' } }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
  private adminEntry(entry: any) { return { id: entry.id, word: entry.word, meaning: entry.meaning, lesson: `${entry.unitTitle}（顺序 ${entry.sortOrder}）`, status: entry.status, version: entry.version, audioState: entry.wordAudioRef ? 'ready' : 'pending', ipa: entry.phonetic, audioRef: entry.wordAudioRef } }
}

function startOfDay(now: Date) { const start = new Date(now); start.setHours(0, 0, 0, 0); return start }
