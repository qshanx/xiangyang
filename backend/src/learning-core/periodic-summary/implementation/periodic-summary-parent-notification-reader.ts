import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { LearningAccess } from '../../access/public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  ParentPeriodicSummaryNotification,
  PeriodicSummaryParentNotificationReader,
} from '../public/v1/parent-periodic-summary-notification-reader.interface'

export type PeriodicSummaryParentNotificationCandidate = {
  summaryRef: string
  revision: number
  type: 'stage' | 'week' | 'month'
  localStart: string
  localEnd: string
  timezone: string
  generatedAt: string
  hasGuardianSnapshot: boolean
}

export interface PeriodicSummaryParentNotificationSource {
  listCandidates(input: {
    learnerRef: `student:${number}`
    asOf: string
  }): Promise<PeriodicSummaryParentNotificationCandidate[]>
}

type Cursor = {
  actorRef: string
  learnerRef: string
  asOf: string
  occurredAt: string
  sourceIdentity: string
}

const TAKE = 20

export class PeriodicSummaryParentNotificationReaderHandler implements PeriodicSummaryParentNotificationReader {
  private readonly cursorKey: Buffer

  constructor(
    private readonly access: LearningAccess,
    private readonly source: PeriodicSummaryParentNotificationSource,
    secret = process.env.PERIODIC_SUMMARY_PARENT_NOTIFICATION_CURSOR_SECRET,
  ) {
    if (!secret || Buffer.byteLength(secret) < 32) {
      throw new LearningCoreError('dependency_unavailable', '家长阶段总结通知游标密钥未配置')
    }
    this.cursorKey = createHash('sha256').update(secret).digest()
  }

  async list(input: Parameters<PeriodicSummaryParentNotificationReader['list']>[0]) {
    this.input(input)
    const after = input.cursor ? this.openCursor(input.cursor, input) : undefined
    await this.authorize(input)

    let candidates: PeriodicSummaryParentNotificationCandidate[]
    try {
      candidates = await this.source.listCandidates({ learnerRef: input.learnerRef, asOf: input.asOf })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '家长阶段总结通知暂时不可用')
    }

    const latest = new Map<string, PeriodicSummaryParentNotificationCandidate>()
    for (const candidate of candidates) {
      this.candidate(candidate)
      if (candidate.generatedAt > input.asOf) continue
      const logicalRange = this.logicalRange(candidate)
      const current = latest.get(logicalRange)
      if (!current || candidate.revision > current.revision) {
        latest.set(logicalRange, candidate)
      } else if (candidate.revision === current.revision && candidate.summaryRef !== current.summaryRef) {
        throw new LearningCoreError('dependency_unavailable', '家长阶段总结通知来源不一致')
      }
    }

    const page = [...latest.values()]
      .map(candidate => this.notification(input.learnerRef, candidate))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.sourceIdentity.localeCompare(a.sourceIdentity))
      .filter(item => !after || item.occurredAt < after.occurredAt || (item.occurredAt === after.occurredAt && item.sourceIdentity < after.sourceIdentity))
      .slice(0, TAKE)
    const last = page[page.length - 1]
    return {
      items: page,
      nextCursor: page.length === TAKE && last
        ? this.sealCursor({
            actorRef: input.actor.actorId,
            learnerRef: input.learnerRef,
            asOf: input.asOf,
            occurredAt: last.occurredAt,
            sourceIdentity: last.sourceIdentity,
          })
        : null,
    }
  }

  private async authorize(input: Parameters<PeriodicSummaryParentNotificationReader['list']>[0]) {
    let decision
    try {
      decision = await this.access.authorize({
        actor: input.actor,
        capability: 'periodic_learning_summary.read',
        learnerRef: input.learnerRef,
        context: input.context,
      })
    } catch {
      throw new LearningCoreError('dependency_unavailable', '家长阶段总结通知授权暂时不可用')
    }
    if (
      decision.decision !== 'allow'
      || decision.capability !== 'periodic_learning_summary.read'
      || decision.projectionScope !== 'guardian_summary'
      || decision.parentRef !== input.actor.actorId
      || decision.learnerRef !== input.learnerRef
      || !decision.auditRef.trim()
    ) throw new LearningCoreError('forbidden', '家长阶段总结通知未获当前授权')
  }

  private notification(
    learnerRef: `student:${number}`,
    candidate: PeriodicSummaryParentNotificationCandidate,
  ): ParentPeriodicSummaryNotification {
    const sourceIdentity = `periodic-report-range:${createHash('sha256')
      .update([learnerRef, candidate.type, candidate.localStart, candidate.localEnd, candidate.timezone].join('\u0000'))
      .digest('hex')
      .slice(0, 32)}` as const
    return {
      sourceIdentity,
      title: candidate.type === 'stage' ? '阶段学习总结' : candidate.type === 'week' ? '自然周学习总结' : '自然月学习总结',
      range: {
        type: candidate.type,
        localStart: candidate.localStart,
        localEnd: candidate.localEnd,
        timezone: 'Asia/Shanghai',
      },
      occurredAt: candidate.generatedAt,
      destination: { kind: 'parent_periodic_report', summaryRef: candidate.summaryRef },
    }
  }

  private input(input: Parameters<PeriodicSummaryParentNotificationReader['list']>[0]) {
    if (
      input.actor.role !== 'parent'
      || !isCanonicalNumericLearningRef(input.actor.actorId, 'parent')
      || !isCanonicalNumericLearningRef(input.learnerRef, 'student')
      || !this.utc(input.asOf)
      || !input.context.requestId.trim()
      || !input.context.correlationId.trim()
      || !this.utc(input.context.occurredAt)
      || input.asOf > input.context.occurredAt
      || (input.cursor !== undefined && (typeof input.cursor !== 'string' || !input.cursor || input.cursor.length > 2000))
    ) throw new LearningCoreError('invalid_command', '家长阶段总结通知请求无效')
  }

  private candidate(candidate: PeriodicSummaryParentNotificationCandidate) {
    if (
      !candidate
      || !/^periodic-learning-summary:[A-Za-z0-9][A-Za-z0-9:_-]{0,158}$/.test(candidate.summaryRef)
      || !Number.isSafeInteger(candidate.revision)
      || candidate.revision < 1
      || !['stage', 'week', 'month'].includes(candidate.type)
      || !this.localDate(candidate.localStart)
      || !this.localDate(candidate.localEnd)
      || candidate.localStart > candidate.localEnd
      || candidate.timezone !== 'Asia/Shanghai'
      || !this.utc(candidate.generatedAt)
      || candidate.hasGuardianSnapshot !== true
    ) throw new LearningCoreError('dependency_unavailable', '家长阶段总结通知来源无效')
  }

  private logicalRange(candidate: PeriodicSummaryParentNotificationCandidate) {
    return [candidate.type, candidate.localStart, candidate.localEnd, candidate.timezone].join('\u0000')
  }

  private sealCursor(cursor: Cursor): string {
    const payload = Buffer.from(JSON.stringify({ v: 1, ...cursor })).toString('base64url')
    const signed = `v1.${payload}`
    return `${signed}.${createHmac('sha256', this.cursorKey).update(signed).digest('base64url')}`
  }

  private openCursor(
    token: string,
    input: Parameters<PeriodicSummaryParentNotificationReader['list']>[0],
  ): Cursor {
    try {
      const [version, payload, signature] = token.split('.')
      const signed = `${version}.${payload}`
      const expected = createHmac('sha256', this.cursorKey).update(signed).digest()
      const actual = Buffer.from(signature, 'base64url')
      if (version !== 'v1' || actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error()
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
      if (
        decoded?.v !== 1
        || decoded.actorRef !== input.actor.actorId
        || decoded.learnerRef !== input.learnerRef
        || decoded.asOf !== input.asOf
        || !this.utc(decoded.occurredAt)
        || !/^periodic-report-range:[a-f0-9]{32}$/.test(decoded.sourceIdentity)
      ) throw new Error()
      return decoded
    } catch {
      throw new LearningCoreError('invalid_command', '家长阶段总结通知游标无效')
    }
  }

  private utc(value: unknown): value is string {
    if (typeof value !== 'string') return false
    const date = new Date(value)
    return Number.isFinite(date.getTime()) && date.toISOString() === value
  }

  private localDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
    return new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  }
}
