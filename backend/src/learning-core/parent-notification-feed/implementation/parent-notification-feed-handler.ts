import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { LearningAccess } from '../../access/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import type { CollaborationReminder } from '../../collaboration-reminder/public/v1'
import type { PeriodicSummaryParentNotificationReader } from '../../periodic-summary/public/v1'
import type { ParentTaskSummaryNotificationReader } from '../../parent-task-summary/implementation/parent-task-summary-notification-reader'
import type { ParentTeacherFeedbackNotificationReader } from '../../intervention/implementation/parent-teacher-feedback-notification-reader'
import type { ParentNotification, ParentNotificationFeed } from '../public/v1'

type Raw = ParentNotification & { notificationKey: string }
type Cursor = { asOf: string; occurredAt: string; notificationKey: string }
const TAKE = 20

/** Source adapters may disappear independently; their failure hides only that class. */
export class ParentNotificationFeedHandler implements ParentNotificationFeed {
  private readonly key: Buffer
  constructor(
    private readonly access: LearningAccess,
    private readonly collaboration: CollaborationReminder | undefined,
    secret = process.env.PARENT_NOTIFICATION_FEED_CURSOR_SECRET,
    private readonly periodicReports?: PeriodicSummaryParentNotificationReader,
    private readonly taskReminders?: ParentTaskSummaryNotificationReader,
    private readonly teacherFeedback?: ParentTeacherFeedbackNotificationReader,
  ) {
    if (!secret || Buffer.byteLength(secret) < 32) throw new LearningCoreError('dependency_unavailable', '家长通知游标密钥未配置')
    this.key = createHash('sha256').update(secret).digest()
  }
  async list(input: Parameters<ParentNotificationFeed['list']>[0]) {
    this.input(input)
    const after = input.cursor ? this.open(input.cursor, input.actor, input.learnerRef) : undefined
    const asOf = after?.asOf ?? input.context.occurredAt
    const decision = await this.access.authorize({ actor: input.actor, learnerRef: input.learnerRef, capability: 'parent_task_summary.read', context: input.context })
    if (decision.decision !== 'allow') throw new LearningCoreError('forbidden', '家长通知未获当前授权')
    const all = await this.collect(input, asOf)
    const eligible = this.dedupe(all).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.notificationKey.localeCompare(a.notificationKey))
      .filter(item => !after || item.occurredAt < after.occurredAt || (item.occurredAt === after.occurredAt && item.notificationKey < after.notificationKey))
    const page = eligible.slice(0, TAKE)
    const last = page[page.length - 1]
    return { items: page.map(({ notificationKey: _key, ...item }) => item), nextCursor: eligible.length > TAKE && last ? this.seal({ asOf, occurredAt: last.occurredAt, notificationKey: last.notificationKey }, input.actor, input.learnerRef) : null }
  }
  private async collect(input: Parameters<ParentNotificationFeed['list']>[0], asOf: string): Promise<Raw[]> {
    const [collaboration, periodicReports, taskReminders, teacherFeedback] = await Promise.all([
      this.collectCollaboration(input, asOf),
      this.collectPeriodicReports(input, asOf),
      this.collectTaskReminders(input, asOf),
      this.collectTeacherFeedback(input, asOf),
    ])
    return [...collaboration, ...periodicReports, ...taskReminders, ...teacherFeedback]
  }
  private async collectCollaboration(input: Parameters<ParentNotificationFeed['list']>[0], asOf: string): Promise<Raw[]> {
    if (!this.collaboration) return []
    try {
      const items: Raw[] = []
      const seen = new Set<string>()
      let cursor: string | undefined
      for (;;) {
        const result = await this.collaboration.listParentNotificationSafe({ actor: input.actor, learnerRef: input.learnerRef, ...(cursor ? { cursor } : {}), context: { ...input.context, occurredAt: asOf } })
        if (!Array.isArray(result.items) || (result.nextCursor !== null && (typeof result.nextCursor !== 'string' || !result.nextCursor))) throw new Error('invalid_collaboration_page')
        items.push(...result.items.flatMap<Raw>(item => {
          if (item.occurredAt > asOf || !this.task(item.task)) return []
          if (item.kind === 'teacher_reminder_sent') return [{ notificationKey: `collaboration:teacher:${item.reminderRef}`, occurredAt: item.occurredAt, source: 'collaboration_reminder' as const, summary: '班主任发出提醒' as const, destination: { kind: 'task_detail' as const } }]
          if (item.kind === 'student_reminder_receipt' && item.receipt) return [{ notificationKey: `collaboration:receipt:${item.reminderRef}:${item.receipt}`, occurredAt: item.occurredAt, source: 'collaboration_reminder' as const, summary: '学生已提交回执' as const, destination: { kind: 'task_detail' as const } }]
          return []
        }))
        if (result.nextCursor === null) return items
        if (seen.has(result.nextCursor)) throw new Error('collaboration_cursor_loop')
        seen.add(result.nextCursor); cursor = result.nextCursor
      }
    } catch { return [] }
  }
  private async collectPeriodicReports(input: Parameters<ParentNotificationFeed['list']>[0], asOf: string): Promise<Raw[]> {
    if (!this.periodicReports) return []
    try {
      const items: Raw[] = []
      const seen = new Set<string>()
      let cursor: string | undefined
      for (;;) {
        const result = await this.periodicReports.list({ actor: input.actor, learnerRef: input.learnerRef, asOf, ...(cursor ? { cursor } : {}), context: { ...input.context, occurredAt: asOf } })
        if (!Array.isArray(result.items) || (result.nextCursor !== null && (typeof result.nextCursor !== 'string' || !result.nextCursor))) throw new Error('invalid_periodic_page')
        items.push(...result.items.flatMap<Raw>(item => {
        if (
          item.occurredAt > asOf
          || !/^periodic-report-range:[a-f0-9]{32}$/.test(item.sourceIdentity)
          || !this.utc(item.occurredAt)
          || !['阶段学习总结', '自然周学习总结', '自然月学习总结'].includes(item.title)
          || !item.range
          || !['stage', 'week', 'month'].includes(item.range.type)
          || !/^\d{4}-\d{2}-\d{2}$/.test(item.range.localStart)
          || !/^\d{4}-\d{2}-\d{2}$/.test(item.range.localEnd)
          || item.range.timezone !== 'Asia/Shanghai'
          || item.destination?.kind !== 'parent_periodic_report'
          || !/^periodic-learning-summary:[A-Za-z0-9][A-Za-z0-9:_-]{0,158}$/.test(item.destination.summaryRef)
        ) return []
          return [{ notificationKey: `periodic:${item.sourceIdentity}`, occurredAt: item.occurredAt, source: 'periodic_report' as const, summary: '学习报告已更新' as const, destination: { kind: 'periodic_report' as const } }]
        }))
        if (result.nextCursor === null) return items
        if (seen.has(result.nextCursor)) throw new Error('periodic_cursor_loop')
        seen.add(result.nextCursor); cursor = result.nextCursor
      }
    } catch { return [] }
  }
  private async collectTaskReminders(input: Parameters<ParentNotificationFeed['list']>[0], asOf: string): Promise<Raw[]> {
    if (!this.taskReminders) return []
    try {
      const result = await this.taskReminders.list({ actor: input.actor, learnerRef: input.learnerRef, asOf })
      return result.flatMap(item => item.occurredAt <= asOf && this.utc(item.occurredAt) && /^task-reminder:daily-task:[1-9]\d*$/.test(item.sourceIdentity) && item.destination.kind === 'parent_task_summary' && typeof item.destination.ref === 'string' && item.destination.ref.length > 0 ? [{ notificationKey: `task:${item.sourceIdentity}`, occurredAt: item.occurredAt, source: 'task_reminder' as const, summary: '学习任务提醒' as const, destination: { kind: 'task_detail' as const } }] : [])
    } catch { return [] }
  }
  private async collectTeacherFeedback(input: Parameters<ParentNotificationFeed['list']>[0], asOf: string): Promise<Raw[]> {
    if (!this.teacherFeedback) return []
    try {
      const result = await this.teacherFeedback.list({ learnerRef: input.learnerRef, asOf })
      return result.flatMap(item => item.occurredAt <= asOf && this.utc(item.occurredAt) && /^teacher-task-feedback:[A-Za-z0-9][A-Za-z0-9:_-]{0,158}$/.test(item.sourceIdentity) ? [{ notificationKey: `feedback:${item.sourceIdentity}`, occurredAt: item.occurredAt, source: 'teacher_feedback' as const, summary: '教师已就该任务提供反馈' as const, destination: { kind: 'teacher_feedback' as const } }] : [])
    } catch { return [] }
  }
  private dedupe(items: Raw[]) { return [...new Map(items.map(item => [item.notificationKey, item])).values()] }
  private task(value: unknown): value is { taskRef: string; taskType: string; title: string } { return !!value && typeof (value as any).taskRef === 'string' && typeof (value as any).title === 'string' && ['practice', 'review', 'lesson', 'daily'].includes((value as any).taskType) }
  private utc(value: string) { const date = new Date(value); return Number.isFinite(date.getTime()) && date.toISOString() === value }
  private input(input: Parameters<ParentNotificationFeed['list']>[0]) { if (!/^parent:[1-9]\d*$/.test(input.actor.actorId) || input.actor.role !== 'parent' || !/^student:[1-9]\d*$/.test(input.learnerRef) || !input.context.requestId.trim() || !input.context.correlationId.trim() || new Date(input.context.occurredAt).toISOString() !== input.context.occurredAt) throw new LearningCoreError('invalid_command', '家长通知请求无效') }
  private seal(cursor: Cursor, actor: { actorId: string; role: string }, learnerRef: string) { const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', this.key, iv); const ciphertext = Buffer.concat([cipher.update(JSON.stringify({ v: 1, actorRef: actor.actorId, role: actor.role, learnerRef, view: 'parent_notification_feed', ...cursor }), 'utf8'), cipher.final()]); const signed = `v1.${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}`; return `${signed}.${createHmac('sha256', this.key).update(signed).digest('base64url')}` }
  private open(token: string, actor: { actorId: string; role: string }, learnerRef: string): Cursor { try { const [version, iv, ciphertext, tag, signature] = token.split('.'); const signed = `${version}.${iv}.${ciphertext}.${tag}`; const expected = createHmac('sha256', this.key).update(signed).digest(); const actual = Buffer.from(signature, 'base64url'); if (version !== 'v1' || actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error(); const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url')); decipher.setAuthTag(Buffer.from(tag, 'base64url')); const parsed = JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString()); if (parsed?.v !== 1 || parsed.actorRef !== actor.actorId || parsed.role !== actor.role || parsed.learnerRef !== learnerRef || parsed.view !== 'parent_notification_feed' || !this.utc(parsed.asOf) || !this.utc(parsed.occurredAt) || typeof parsed.notificationKey !== 'string' || !/^(collaboration|periodic|task|feedback):/.test(parsed.notificationKey)) throw new Error(); return parsed } catch { throw new LearningCoreError('invalid_command', '家长通知游标无效') } }
}
