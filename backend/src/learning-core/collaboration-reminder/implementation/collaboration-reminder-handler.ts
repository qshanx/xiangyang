import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { LearningAccess } from '../../access/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { CollaborationReminder, CollaborationReminderContext, CollaborationReminderRecord, CollaborationReminderReceipt, CollaborationReminderTask, CollaborationReminderTimelineItem, CollaborationReminderType } from '../public/v1'

export type ReminderCursor = { sentAt: string; reminderId: number }
export type StoredReminder = CollaborationReminderRecord & { senderRef: string; reminderId: number; stateVersion: number }
export interface CollaborationReminderStore {
  task(input: { learnerRef: string; taskRef: string }): Promise<CollaborationReminderTask | null>
  send(input: { senderRef: string; senderKind: 'parent' | 'head_teacher'; learnerRef: string; task: CollaborationReminderTask; reminderType: CollaborationReminderType; body: string; idempotencyKey: string; fingerprint: string; sentAt: string }): Promise<{ record: StoredReminder; replayed: boolean }>
  list(input: { learnerRef: string; senderRef?: string; senderKind?: 'parent' | 'head_teacher'; after?: ReminderCursor; take: number; receipt?: 'pending' | 'replied' }): Promise<StoredReminder[]>
  count(input: { learnerRef: string; receipt: 'pending' | 'replied' }): Promise<number>
  reply(input: { learnerRef: string; reminderRef: string; receipt: CollaborationReminderReceipt; idempotencyKey: string; fingerprint: string; repliedAt: string }): Promise<{ record: StoredReminder; replayed: boolean } | null>
}

const SEND_CAPABILITY = 'collaboration_reminder.send' as const
const READ_CAPABILITY = 'collaboration_reminder.read' as const
const TAKE = 20

export class CollaborationReminderHandler implements CollaborationReminder {
  private readonly cursorKey: Buffer
  constructor(private readonly access: LearningAccess, private readonly store: CollaborationReminderStore, cursorSecret = process.env.COLLABORATION_REMINDER_CURSOR_SECRET) {
    if (!cursorSecret || Buffer.byteLength(cursorSecret) < 32) throw new LearningCoreError('dependency_unavailable', '协作提醒游标密钥未配置')
    this.cursorKey = createHash('sha256').update(cursorSecret).digest()
  }

  async send(input: Parameters<CollaborationReminder['send']>[0]) {
    this.command(input.actor, input.learnerRef, input.context)
    if (!this.type(input.reminderType) || typeof input.body !== 'string' || input.body.trim().length > 300 || !input.body.trim() || !isCanonicalNumericLearningRef(input.taskRef, 'daily-task')) throw new LearningCoreError('invalid_command', '协作提醒内容无效')
    const senderKind = input.actor.role === 'parent' ? 'parent' : input.actor.role === 'teacher' ? 'head_teacher' : null
    if (!senderKind) throw new LearningCoreError('forbidden', '当前角色不能发送协作提醒')
    await this.allow(input.actor, input.learnerRef, SEND_CAPABILITY)
    const task = await this.store.task({ learnerRef: input.learnerRef, taskRef: input.taskRef })
    if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
    const stored = await this.store.send({ senderRef: input.actor.actorId, senderKind, learnerRef: input.learnerRef, task, reminderType: input.reminderType, body: input.body.trim(), idempotencyKey: input.context.idempotencyKey, fingerprint: this.hash([input.actor.actorId, input.learnerRef, input.taskRef, input.reminderType, input.body.trim()]), sentAt: input.context.occurredAt })
    return { ...this.publicRecord(stored.record), replayed: stored.replayed }
  }

  async listInbox(input: Parameters<CollaborationReminder['listInbox']>[0]) {
    this.query(input.actor, input.learnerRef, input.context)
    if (input.actor.role !== 'student' || input.actor.actorId !== input.learnerRef) throw new LearningCoreError('forbidden', '仅学生可读取协作提醒')
    const take = input.limit ?? TAKE
    if (!Number.isSafeInteger(take) || take < 1 || take > TAKE) throw new LearningCoreError('invalid_command', '协作提醒分页参数无效')
    return this.fullPage(await this.store.list({ learnerRef: input.learnerRef, after: this.cursor(input.cursor, input.actor, input.learnerRef, 'inbox'), take, ...(input.status ? { receipt: input.status === 'requires_response' ? 'pending' : 'replied' } : {}) }), input.actor, input.learnerRef, 'inbox', take)
  }

  async countInbox(input: Parameters<CollaborationReminder['countInbox']>[0]) {
    this.query(input.actor, input.learnerRef, input.context)
    if (input.actor.role !== 'student' || input.actor.actorId !== input.learnerRef) throw new LearningCoreError('forbidden', '仅学生可读取协作提醒')
    const [requiresResponse, resolved] = await Promise.all([
      this.store.count({ learnerRef: input.learnerRef, receipt: 'pending' }),
      this.store.count({ learnerRef: input.learnerRef, receipt: 'replied' }),
    ])
    return { requiresResponse, resolved }
  }

  async reply(input: Parameters<CollaborationReminder['reply']>[0]) {
    this.command(input.actor, input.learnerRef, input.context)
    if (input.actor.role !== 'student' || input.actor.actorId !== input.learnerRef) throw new LearningCoreError('forbidden', '仅学生可回执协作提醒')
    if (!/^collaboration-reminder:[1-9]\d*$/.test(input.reminderRef) || !this.receipt(input.receipt)) throw new LearningCoreError('invalid_command', '协作提醒回执无效')
    const result = await this.store.reply({ learnerRef: input.learnerRef, reminderRef: input.reminderRef, receipt: input.receipt, idempotencyKey: input.context.idempotencyKey, fingerprint: this.hash([input.learnerRef, input.reminderRef, input.receipt]), repliedAt: input.context.occurredAt })
    if (!result) throw new LearningCoreError('not_found', '协作提醒不存在')
    return { reminderRef: result.record.reminderRef, receipt: result.record.receipt!, repliedAt: result.record.repliedAt!, replayed: result.replayed }
  }

  async listOwnOutbox(input: Parameters<CollaborationReminder['listOwnOutbox']>[0]) {
    this.query(input.actor, input.learnerRef, input.context)
    if (input.actor.role !== 'parent' && input.actor.role !== 'teacher') throw new LearningCoreError('forbidden', '当前角色不能读取协作提醒发件箱')
    await this.allow(input.actor, input.learnerRef, READ_CAPABILITY)
    const senderKind = input.actor.role === 'parent' ? 'parent' : 'head_teacher'
    return this.fullPage(await this.store.list({ learnerRef: input.learnerRef, senderRef: input.actor.actorId, senderKind, after: this.cursor(input.cursor, input.actor, input.learnerRef, 'outbox'), take: TAKE }), input.actor, input.learnerRef, 'outbox')
  }

  async listTimeline(input: Parameters<CollaborationReminder['listTimeline']>[0]) {
    this.query(input.actor, input.learnerRef, input.context)
    if (input.actor.role !== 'parent' && input.actor.role !== 'teacher') throw new LearningCoreError('forbidden', '当前角色不能读取协作时间线')
    await this.allow(input.actor, input.learnerRef, READ_CAPABILITY)
    return this.timelinePage(await this.store.list({ learnerRef: input.learnerRef, after: this.cursor(input.cursor, input.actor, input.learnerRef, 'timeline'), take: TAKE }), input.actor, input.learnerRef, 'timeline')
  }

  async listParentNotificationSafe(input: Parameters<CollaborationReminder['listParentNotificationSafe']>[0]) {
    this.query(input.actor, input.learnerRef, input.context)
    await this.allow(input.actor, input.learnerRef, READ_CAPABILITY)
    const records = await this.store.list({ learnerRef: input.learnerRef, after: this.cursor(input.cursor, input.actor, input.learnerRef, 'notification'), take: TAKE })
    const items = records.flatMap(record => {
      const task = record.task
      const output: Array<{ reminderRef: string; kind: 'teacher_reminder_sent' | 'student_reminder_receipt'; task: CollaborationReminderTask; occurredAt: string; receipt?: CollaborationReminderReceipt }> = []
      if (record.senderKind === 'head_teacher') output.push({ reminderRef: record.reminderRef, kind: 'teacher_reminder_sent', task, occurredAt: record.sentAt })
      if (record.receipt) output.push({ reminderRef: record.reminderRef, kind: 'student_reminder_receipt', task, occurredAt: record.repliedAt!, receipt: record.receipt })
      return output
    })
    const last = records[records.length - 1]
    return { items, nextCursor: records.length === TAKE && last ? this.encodeCursor(last, input.actor, input.learnerRef, 'notification') : null }
  }

  private async allow(actor: Parameters<CollaborationReminder['send']>[0]['actor'], learnerRef: string, capability: typeof SEND_CAPABILITY | typeof READ_CAPABILITY) {
    const decision = await this.access.authorize({ actor, learnerRef, capability, context: { requestId: `collaboration-reminder:${Date.now()}`, correlationId: `collaboration-reminder:${Date.now()}`, occurredAt: new Date().toISOString() } })
    if (decision.decision !== 'allow') throw new LearningCoreError('forbidden', '协作提醒未获当前授权')
    if (actor.role === 'teacher' && decision.reason !== 'teaching_assignment') throw new LearningCoreError('forbidden', '仅当前班主任可操作协作提醒')
  }
  private fullPage(records: StoredReminder[], actor: { actorId: string; role: string }, learnerRef: string, view: 'inbox' | 'outbox', take = TAKE) {
    const items = records.map(record => this.publicRecord(record))
    const last = records[records.length - 1]
    return { items, nextCursor: records.length === take && last ? this.encodeCursor(last, actor, learnerRef, view) : null }
  }
  private timelinePage(records: StoredReminder[], actor: { actorId: string; role: string }, learnerRef: string, view: 'timeline') {
    const items = records.map(record => this.timelineRecord(record))
    const last = records[records.length - 1]
    return { items, nextCursor: records.length === TAKE && last ? this.encodeCursor(last, actor, learnerRef, view) : null }
  }
  private publicRecord(record: StoredReminder): CollaborationReminderRecord { const { senderRef: _senderRef, reminderId: _reminderId, stateVersion: _stateVersion, ...value } = record; return value }
  private timelineRecord(record: StoredReminder): CollaborationReminderTimelineItem {
    return {
      senderKind: record.senderKind,
      sentAt: record.sentAt,
      reminderType: record.reminderType,
      task: { title: record.task.title, destination: 'task_detail' },
      receiptStatus: record.receipt ? 'replied' : 'pending',
      ...(record.receipt ? { receipt: record.receipt, repliedAt: record.repliedAt! } : {}),
    }
  }
  private command(actor: { actorId: string; role: string }, learnerRef: string, context: { requestId: string; correlationId: string; occurredAt: string; idempotencyKey: string }) { this.query(actor, learnerRef, context); if (!context.idempotencyKey.trim()) throw new LearningCoreError('invalid_command', '幂等键无效') }
  private query(actor: { actorId: string; role: string }, learnerRef: string, context: CollaborationReminderContext) { if (!isCanonicalNumericLearningRef(learnerRef, 'student') || !isCanonicalNumericLearningRef(actor.actorId, actor.role) || !context.requestId.trim() || !context.correlationId.trim() || new Date(context.occurredAt).toISOString() !== context.occurredAt) throw new LearningCoreError('invalid_command', '协作提醒请求无效') }
  private type(value: unknown): value is CollaborationReminderType { return value === 'start' || value === 'complete' || value === 'need_help' }
  private receipt(value: unknown): value is CollaborationReminderReceipt { return value === 'acknowledged' || value === 'starting_now' || value === 'need_help' }
  private hash(parts: string[]) { return createHash('sha256').update(parts.join('\u0000')).digest('hex') }
  private cursor(value: string | undefined, actor: { actorId: string; role: string }, learnerRef: string, view: 'inbox' | 'outbox' | 'timeline' | 'notification'): ReminderCursor | undefined {
    if (!value) return undefined
    try {
      const [version, iv, ciphertext, tag, signature] = value.split('.')
      if (version !== 'v1' || !iv || !ciphertext || !tag || !signature) throw new Error('format')
      const signed = `${version}.${iv}.${ciphertext}.${tag}`
      const expected = createHmac('sha256', this.cursorKey).update(signed).digest()
      const actual = Buffer.from(signature, 'base64url')
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error('signature')
      const decipher = createDecipheriv('aes-256-gcm', this.cursorKey, Buffer.from(iv, 'base64url'))
      decipher.setAuthTag(Buffer.from(tag, 'base64url'))
      const parsed = JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8'))
      if (parsed?.v !== 1 || typeof parsed.sentAt !== 'string' || !Number.isSafeInteger(parsed.reminderId) || parsed.reminderId < 1 || parsed.actorRef !== actor.actorId || parsed.role !== actor.role || parsed.learnerRef !== learnerRef || parsed.view !== view) throw new Error('binding')
      return { sentAt: parsed.sentAt, reminderId: parsed.reminderId }
    } catch { throw new LearningCoreError('invalid_command', '协作提醒游标无效') }
  }
  private encodeCursor(record: StoredReminder, actor: { actorId: string; role: string }, learnerRef: string, view: 'inbox' | 'outbox' | 'timeline' | 'notification') {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.cursorKey, iv)
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify({ v: 1, actorRef: actor.actorId, role: actor.role, learnerRef, view, sentAt: record.sentAt, reminderId: record.reminderId }), 'utf8'), cipher.final()])
    const signed = `v1.${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}`
    return `${signed}.${createHmac('sha256', this.cursorKey).update(signed).digest('base64url')}`
  }
}
