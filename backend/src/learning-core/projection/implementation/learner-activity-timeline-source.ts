import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import type { LearningCalendarPolicy, LearningEvidenceReader, LearningEvidenceRecord } from '../../public/v1'
import { LearningCoreError } from '../../public/v1'
import type { LearnerActivityCalendarDay, LearnerActivityCalendarItem, LearnerActivityTimelineItem } from '../public/v1'
import type { PrismaLearnerActivityIdentityStore } from '../adapters/prisma/prisma-learner-activity-identity-store'

const DISPLAYED_BEHAVIOR_TYPES = ['tutor_answered', 'lesson_completed', 'practice_submitted', 'correction_completed', 'teachback_submitted', 'retest_submitted', 'task_completed', 'legacy_imported'] as const
const PRACTICE_BEHAVIOR_TYPES = ['practice_submitted', 'correction_completed', 'teachback_submitted', 'retest_submitted'] as const
const DETAIL_REF_PREFIX = 'learning-activity-demo.v1'
const DETAIL_REF_TTL_MS = 15 * 60 * 1000

export type LearnerActivityClock = { now(): Date }
const SERVER_CLOCK: LearnerActivityClock = { now: () => new Date() }

/**
 * #45 reads canonical evidence through a projection-private durable identity index.
 * The index stores only evidence pointers and local dates; it never copies evidence payloads.
 */
export class LearnerActivityTimelineSource {
  constructor(
    private readonly evidence: LearningEvidenceReader,
    private readonly calendar: LearningCalendarPolicy,
    private readonly identities?: PrismaLearnerActivityIdentityStore,
    private readonly clock: LearnerActivityClock = SERVER_CLOCK,
  ) {}

  async read(input: { learnerRef: `student:${number}`; occurredAt: string; filter: 'all' | 'practice'; limit: number; from?: string; until?: string; cursor?: string }) {
    await this.refresh(input.learnerRef)
    const behaviorTypes = input.filter === 'practice' ? PRACTICE_BEHAVIOR_TYPES : DISPLAYED_BEHAVIOR_TYPES
    const cursor = input.cursor ? await this.identityStore().find({ learnerRef: input.learnerRef, activityRef: input.cursor }) : undefined
    if (input.cursor && !cursor) throw new LearningCoreError('invalid_command', '学习足迹游标无效')
    const result = await this.evidence.querySnapshot({ learnerRef: input.learnerRef, behaviorTypes: [...behaviorTypes], limit: input.limit, ...(input.from ? { occurredFrom: input.from } : {}), ...(input.until ? { occurredBefore: input.until } : {}), ...(cursor ? { cursor: cursor.evidenceRef } : {}) })
    if (!Array.isArray(result.records) || result.records.length > input.limit || !this.nonBlank(result.sourceVersion, 2048)) {
      throw new LearningCoreError('dependency_unavailable', '学习足迹事实数量无效')
    }
    try {
      if (await this.evidence.compareSourceVersions({ learnerRef: input.learnerRef, candidate: result.sourceVersion, reference: result.sourceVersion }) !== 'same') {
        throw new Error('invalid_source_fence')
      }
    } catch {
      throw new LearningCoreError('dependency_unavailable', '学习足迹事实版本无效')
    }
    const requestDay = await this.calendar.localDate({ learnerRef: input.learnerRef, occurredAt: input.occurredAt })
    if (!this.localDate(requestDay.localDate) || !this.timezone(requestDay.timezone)) throw new LearningCoreError('dependency_unavailable', '学习足迹日期策略无效')
    const items = await Promise.all(result.records.map(async record => {
      const day = await this.calendar.localDate({ learnerRef: input.learnerRef, occurredAt: record.occurredAt })
      if (!this.localDate(day.localDate) || day.timezone !== requestDay.timezone) throw new LearningCoreError('dependency_unavailable', '学习足迹日期策略不一致')
      return { record, item: { ...this.item(record, input.learnerRef), localDate: day.localDate } }
    }))
    const output = await Promise.all(items.map(async ({ record, item }) => {
      const identity = await this.identityStore().findByEvidenceRef({ learnerRef: input.learnerRef, evidenceRef: record.evidenceRef })
      if (!identity) throw new LearningCoreError('dependency_unavailable', '学习足迹身份索引不完整')
      return { ...item, activityRef: identity.activityRef }
    }))
    return { timezone: requestDay.timezone, items: output, ...(result.nextCursor && output.length ? { nextCursor: output[output.length - 1].activityRef } : {}) }
  }

  async readCalendar(input: { learnerRef: `student:${number}`; month: string; occurredAt?: string }) {
    await this.refresh(input.learnerRef)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) throw new LearningCoreError('invalid_command', '学习足迹月份无效')
    const occurredAt = input.occurredAt ?? this.now()
    if (!this.instant(occurredAt)) throw new LearningCoreError('invalid_command', '学习足迹查询时间无效')
    const currentDay = await this.calendar.localDate({ learnerRef: input.learnerRef, occurredAt })
    if (!this.localDate(currentDay.localDate) || !this.timezone(currentDay.timezone)) throw new LearningCoreError('dependency_unavailable', '学习足迹日期策略无效')
    const monthDistance = this.monthIndex(currentDay.localDate.slice(0, 7)) - this.monthIndex(input.month)
    if (monthDistance < 0 || monthDistance > 24) throw new LearningCoreError('invalid_command', '学习足迹月份超出范围')
    const range = await this.calendar.month({ yearMonth: input.month })
    if (!this.timezone(range.timezone) || !this.instant(range.periodStart) || !this.instant(range.periodEnd) || !this.localDate(range.localStart) || !this.localDate(range.localEnd) || range.localStart.slice(0, 7) !== input.month || range.localEnd.slice(0, 7) !== input.month || !Number.isSafeInteger(range.localDayCount) || range.localDayCount < 28 || range.localDayCount > 31 || !Array.isArray(range.localDates) || range.localDates.length !== range.localDayCount || range.localDates.some((localDate, index) => !this.localDate(localDate) || localDate.slice(0, 7) !== input.month || (index > 0 && range.localDates[index - 1] >= localDate))) {
      throw new LearningCoreError('dependency_unavailable', '学习足迹月份策略无效')
    }
    const rangeRecords = await this.readRange({ learnerRef: input.learnerRef, occurredFrom: range.periodStart, occurredBefore: range.periodEnd })
    const records = rangeRecords.records
    const days = range.localDates
    const byDate = new Map(days.map(localDate => [localDate, [] as LearnerActivityCalendarItem[]]))
    const indexed = new Map(await Promise.all(records.map(async record => {
      const identity = await this.identityStore().findByEvidenceRef({ learnerRef: input.learnerRef, evidenceRef: record.evidenceRef })
      if (!identity) throw new LearningCoreError('dependency_unavailable', '学习足迹身份索引不完整')
      return [record.evidenceRef, identity] as const
    })))
    for (const record of records) {
      const day = await this.calendar.localDate({ learnerRef: input.learnerRef, occurredAt: record.occurredAt })
      if (day.timezone !== range.timezone || !this.localDate(day.localDate) || !byDate.has(day.localDate)) throw new LearningCoreError('dependency_unavailable', '学习足迹日期策略不一致')
      const item = this.item(record, input.learnerRef)
      byDate.get(day.localDate)?.push({
        activityRef: indexed.get(record.evidenceRef)?.activityRef || this.invalidIdentity(),
        kind: item.kind,
        occurredAt: item.occurredAt,
        title: item.title,
        summary: item.summary,
        detailStatus: item.detailStatus,
      })
    }
    const output: LearnerActivityCalendarDay[] = days.map(localDate => ({ localDate, activities: byDate.get(localDate) as LearnerActivityCalendarItem[] }))
    return { timezone: range.timezone, monthActiveDays: output.filter(day => day.activities.length > 0).length, currentStreakDays: await this.streak(input.learnerRef, currentDay.localDate), days: output }
  }

  async readDetail(input: { learnerRef: `student:${number}`; activityRef: string }) {
    await this.refresh(input.learnerRef)
    const persistent = await this.identityStore().find({ learnerRef: input.learnerRef, activityRef: input.activityRef })
    let reference: { evidenceRef: string; occurredAt: string }
    let result: Awaited<ReturnType<LearningEvidenceReader['querySnapshot']>>
    if (persistent) {
      reference = persistent
      result = await this.evidence.querySnapshot({ learnerRef: input.learnerRef, evidenceRefs: [persistent.evidenceRef], limit: 1 })
    } else {
      const transient = this.openDetailRef(input.activityRef, input.learnerRef)
      reference = transient
      result = await this.evidence.querySnapshot({ learnerRef: input.learnerRef, idempotencyKey: transient.idempotencyKey, limit: 1 })
    }
    if (!Array.isArray(result.records) || result.records.length !== 1) throw new LearningCoreError('not_found', '学习足迹记录不存在')
    if (!this.nonBlank(result.sourceVersion, 2048)) throw new LearningCoreError('dependency_unavailable', '学习足迹事实版本无效')
    try {
      if (await this.evidence.compareSourceVersions({ learnerRef: input.learnerRef, candidate: result.sourceVersion, reference: result.sourceVersion }) !== 'same') {
        throw new Error('invalid_source_fence')
      }
    } catch {
      throw new LearningCoreError('dependency_unavailable', '学习足迹事实版本无效')
    }
    const record = result.records[0]
    if (record.evidenceRef !== reference.evidenceRef || record.learnerRef !== input.learnerRef || record.occurredAt !== reference.occurredAt) throw new LearningCoreError('not_found', '学习足迹记录不存在')
    const day = await this.calendar.localDate({ learnerRef: input.learnerRef, occurredAt: record.occurredAt })
    if (!this.localDate(day.localDate) || !this.timezone(day.timezone)) throw new LearningCoreError('dependency_unavailable', '学习足迹日期策略无效')
    const item = this.item(record, input.learnerRef)
    return {
      activityRef: input.activityRef,
      localDate: day.localDate,
      kind: item.kind,
      occurredAt: item.occurredAt,
      title: item.title,
      summary: item.summary,
      detailStatus: item.detailStatus,
      detail: item.detailStatus,
    }
  }

  private async readRange(input: { learnerRef: `student:${number}`; occurredFrom: string; occurredBefore: string }): Promise<{ records: LearningEvidenceRecord[]; sourceVersion: string }> {
    const records: LearningEvidenceRecord[] = []
    const cursors = new Set<string>()
    let cursor: string | undefined
    let sourceVersion: string | undefined
    do {
      const page = await this.evidence.querySnapshot({ learnerRef: input.learnerRef, behaviorTypes: [...DISPLAYED_BEHAVIOR_TYPES], occurredFrom: input.occurredFrom, occurredBefore: input.occurredBefore, limit: 50, ...(cursor ? { cursor } : {}), ...(sourceVersion === undefined ? {} : { throughSourceVersion: sourceVersion }) })
      if (!Array.isArray(page.records) || page.records.length > 50 || !this.nonBlank(page.sourceVersion, 2048) || (sourceVersion !== undefined && page.sourceVersion !== sourceVersion)) throw new LearningCoreError('dependency_unavailable', '学习足迹事实分页无效')
      if (sourceVersion === undefined) {
        sourceVersion = page.sourceVersion
        try {
          if (await this.evidence.compareSourceVersions({ learnerRef: input.learnerRef, candidate: sourceVersion, reference: sourceVersion }) !== 'same') {
            throw new Error('invalid_source_fence')
          }
        } catch {
          throw new LearningCoreError('dependency_unavailable', '学习足迹事实版本无效')
        }
      }
      records.push(...page.records)
      cursor = page.nextCursor
      if (cursor !== undefined && (typeof cursor !== 'string' || !cursor || cursors.has(cursor))) throw new LearningCoreError('dependency_unavailable', '学习足迹事实游标无效')
      if (cursor) cursors.add(cursor)
    } while (cursor)
    if (!sourceVersion) throw new LearningCoreError('dependency_unavailable', '学习足迹事实版本无效')
    return { records, sourceVersion }
  }

  private invalidIdentity(): never { throw new LearningCoreError('dependency_unavailable', '学习足迹身份索引不完整') }
  /** Finishes a pinned backfill before bounded Inbox drain, then verifies the current evidence fence. */
  private async refresh(learnerRef: `student:${number}`): Promise<void> {
    const identities = this.identityStore()
    let state = await identities.state(learnerRef)
    const backfillCursors = new Set<string>()
    while (state.backfillStatus !== 'current') {
      const page = await this.evidence.querySnapshot({ learnerRef, limit: 50, ...(state.backfillSourceVersion ? { throughSourceVersion: state.backfillSourceVersion } : {}), ...(state.backfillCursor ? { cursor: state.backfillCursor } : {}) })
      if (!page.sourceVersion || (state.backfillSourceVersion && page.sourceVersion !== state.backfillSourceVersion) || (page.nextCursor && backfillCursors.has(page.nextCursor))) throw new LearningCoreError('dependency_unavailable', '学习足迹索引事实版本无效')
      if (page.nextCursor) backfillCursors.add(page.nextCursor)
      await identities.commitBackfill({ learnerRef, sourceVersion: page.sourceVersion, items: await this.indexInputs(learnerRef, page.records), nextCursor: page.nextCursor })
      state = await identities.state(learnerRef)
    }
    const pending = await identities.pending(learnerRef)
    if (pending.length) {
      const snapshot = await this.evidence.querySnapshot({ learnerRef, evidenceRefs: pending.map(item => item.evidenceRef), limit: 50 })
      if (!snapshot.sourceVersion || snapshot.records.length !== pending.length) throw new LearningCoreError('dependency_unavailable', '学习足迹索引意图无法重建')
      await identities.ackInbox({ learnerRef, sourceVersion: snapshot.sourceVersion, items: await this.indexInputs(learnerRef, snapshot.records), inboxIds: pending.map(item => item.id) })
      if ((await identities.pending(learnerRef, 1)).length) throw new LearningCoreError('dependency_unavailable', '学习足迹索引正在同步')
    }
    const current = await this.evidence.querySnapshot({ learnerRef, limit: 1 })
    state = await identities.state(learnerRef)
    if (!current.sourceVersion || state.backfillStatus !== 'current' || state.indexedSourceVersion !== current.sourceVersion) throw new LearningCoreError('dependency_unavailable', '学习足迹索引版本尚未同步')
  }
  private async indexInputs(learnerRef: `student:${number}`, records: LearningEvidenceRecord[]) {
    return Promise.all(records.filter(record => DISPLAYED_BEHAVIOR_TYPES.includes(record.behaviorType as typeof DISPLAYED_BEHAVIOR_TYPES[number])).map(async record => {
      const day = await this.calendar.localDate({ learnerRef, occurredAt: record.occurredAt })
      if (!this.localDate(day.localDate)) throw new LearningCoreError('dependency_unavailable', '学习足迹日期策略无效')
      return { learnerRef, evidenceRef: record.evidenceRef, kind: this.item(record, learnerRef).kind, occurredAt: record.occurredAt, localDate: day.localDate }
    }))
  }
  private async streak(learnerRef: `student:${number}`, currentLocalDate: string): Promise<number> {
    const dates = new Set(await this.identityStore().localDates(learnerRef))
    let cursor = new Date(`${currentLocalDate}T00:00:00.000Z`)
    let days = 0
    while (dates.has(cursor.toISOString().slice(0, 10))) {
      days += 1
      cursor = new Date(cursor.getTime() - 86_400_000)
    }
    return days
  }
  private identityStore(): PrismaLearnerActivityIdentityStore {
    if (!this.identities) throw new LearningCoreError('dependency_unavailable', '学习足迹身份索引暂时不可用')
    return this.identities
  }

  private sealDetailRef(input: { learnerRef: string; evidenceRef: string; idempotencyKey: string; occurredAt: string }): string {
    if (!this.canonicalReference(input.learnerRef, 'student') || !this.canonicalReference(input.evidenceRef, 'learning-evidence') || !this.nonBlank(input.idempotencyKey, 256) || !this.instant(input.occurredAt)) throw new LearningCoreError('dependency_unavailable', '学习足迹详情引用无效')
    const issuedAt = this.now()
    const expiresAt = new Date(Date.parse(issuedAt) + DETAIL_REF_TTL_MS).toISOString()
    const plaintext = JSON.stringify({ v: 1, ...input, issuedAt, expiresAt })
    const key = this.detailKey()
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
    return `${DETAIL_REF_PREFIX}.${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}`
  }

  private openDetailRef(value: unknown, learnerRef: string): { evidenceRef: string; idempotencyKey: string; occurredAt: string } {
    try {
      if (typeof value !== 'string' || value.length > 2048) throw new Error()
      const parts = value.split('.')
      if (parts.length !== 5) throw new Error()
      const prefix = `${parts[0]}.${parts[1]}`
      const [iv, ciphertext, tag] = parts.slice(2)
      if (prefix !== DETAIL_REF_PREFIX || !iv || !ciphertext || !tag) throw new Error()
      const decipher = createDecipheriv('aes-256-gcm', this.detailKey(), Buffer.from(iv, 'base64url'))
      decipher.setAuthTag(Buffer.from(tag, 'base64url'))
      const parsed = JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8'))
      if (!parsed || parsed.v !== 1 || parsed.learnerRef !== learnerRef || !this.canonicalReference(parsed.evidenceRef, 'learning-evidence') || !this.nonBlank(parsed.idempotencyKey, 256) || !this.instant(parsed.occurredAt) || !this.instant(parsed.issuedAt) || !this.instant(parsed.expiresAt) || Date.parse(parsed.expiresAt) - Date.parse(parsed.issuedAt) !== DETAIL_REF_TTL_MS || Date.parse(parsed.issuedAt) > Date.parse(parsed.expiresAt) || Date.parse(parsed.expiresAt) <= Date.parse(this.now())) throw new Error()
      return { evidenceRef: parsed.evidenceRef, idempotencyKey: parsed.idempotencyKey, occurredAt: parsed.occurredAt }
    } catch (error) {
      if (error instanceof LearningCoreError && error.code === 'dependency_unavailable') throw error
      throw new LearningCoreError('not_found', '学习足迹记录不存在')
    }
  }

  private detailKey(): Buffer {
    const secret = process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET
    if (!this.nonBlank(secret, 4096) || secret.length < 32) throw new LearningCoreError('dependency_unavailable', '学习足迹详情密钥暂不可用')
    return createHash('sha256').update(`${DETAIL_REF_PREFIX}\u0000${secret}`).digest()
  }

  private now(): string {
    const now = this.clock?.now()
    if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new LearningCoreError('dependency_unavailable', '学习足迹时钟暂不可用')
    return now.toISOString()
  }

  private item(record: LearningEvidenceRecord, learnerRef: string): Omit<LearnerActivityTimelineItem, 'localDate' | 'activityRef'> {
    if (record.learnerRef !== learnerRef || !this.instant(record.occurredAt)) throw new LearningCoreError('dependency_unavailable', '学习足迹事实不一致')
    const base = { occurredAt: record.occurredAt, detailStatus: 'not_applicable' as const }
    if (record.behaviorType === 'tutor_answered' && record.source.type === 'learning_unit') return { ...base, kind: 'ai_learning', title: '完成一次 AI 学习交流', summary: '已记录学习交流' }
    if (record.behaviorType === 'lesson_completed' && record.source.type === 'lesson') {
      const minutes = record.result.durationMinutes
      if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 1440) throw new LearningCoreError('dependency_unavailable', '课时足迹时长无效')
      return { ...base, kind: 'lesson', title: '完成课时学习', summary: `已完成 ${minutes} 分钟学习` }
    }
    if (record.behaviorType === 'practice_submitted' && record.source.type === 'practice') return { ...base, kind: 'practice', title: '完成一次练习', summary: '已提交练习结果', detailStatus: 'summary_only' as const }
    if (record.behaviorType === 'correction_completed' && record.source.type === 'wrong_question') {
      return record.result.status === 'failed'
        ? { ...base, kind: 'correction', title: '错题复盘待确认', summary: '已记录本次原题作答' }
        : { ...base, kind: 'correction', title: '完成一次订正', summary: '已记录订正结果' }
    }
    if (record.behaviorType === 'teachback_submitted' && record.source.type === 'teachback') return { ...base, kind: 'teachback', title: '完成一次阐述', summary: '已提交本次阐述' }
    if (record.behaviorType === 'retest_submitted' && record.source.type === 'task') return { ...base, kind: 'retest', title: '完成一次复测', summary: '已提交本次复测' }
    if (record.behaviorType === 'task_completed' && record.source.type === 'task') return { ...base, kind: 'task', title: '完成一项学习任务', summary: '已记录任务完成' }
    if (record.behaviorType === 'legacy_imported' && record.source.type === 'legacy_import') return { ...base, kind: 'other', title: '历史学习记录', summary: '仅保留安全汇总' }
    throw new LearningCoreError('dependency_unavailable', '学习足迹事实类型无效')
  }

  private instant(value: unknown): value is string { const time = typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(time) && new Date(time).toISOString() === value }
  private localDate(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value }
  private monthIndex(value: string): number { return Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1 }
  private timezone(value: unknown): value is string { return typeof value === 'string' && value.length > 0 && value.length <= 100 }
  private canonicalReference(value: unknown, prefix: string): value is string { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
  private nonBlank(value: unknown, max: number): value is string { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
}
