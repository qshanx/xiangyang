import { LearningCoreError } from '../../public/v1/errors'
import type { CollaborationReminderTask } from '../public/v1'
import type { CollaborationReminderStore, ReminderCursor, StoredReminder } from '../implementation/collaboration-reminder-handler'

/** Deterministic core test store. Production privacy and authorization stay in the handler. */
export class InMemoryCollaborationReminderStore implements CollaborationReminderStore {
  private nextId = 1
  private readonly reminders = new Map<number, StoredReminder & { sendKey: string; sendFingerprint: string; replyKey?: string; replyFingerprint?: string }>()
  constructor(private readonly tasks = new Map<string, CollaborationReminderTask>()) {}
  async task(input: { learnerRef: string; taskRef: string }) { return this.tasks.get(`${input.learnerRef}:${input.taskRef}`) ?? null }
  async send(input: Parameters<CollaborationReminderStore['send']>[0]) {
    const sendKey = `${input.senderKind}:${input.senderRef}:${input.idempotencyKey}`
    const prior = [...this.reminders.values()].find(item => item.sendKey === sendKey)
    if (prior) {
      if (prior.sendFingerprint !== input.fingerprint) throw new LearningCoreError('idempotency_conflict', '协作提醒幂等键冲突')
      return { record: this.copy(prior), replayed: true }
    }
    const reminderId = this.nextId++
    const record: StoredReminder & { sendKey: string; sendFingerprint: string } = { reminderId, reminderRef: `collaboration-reminder:${reminderId}`, senderRef: input.senderRef, senderKind: input.senderKind, learnerRef: input.learnerRef as `student:${number}`, task: input.task, reminderType: input.reminderType, body: input.body, sentAt: input.sentAt, receipt: null, repliedAt: null, stateVersion: 1, sendKey, sendFingerprint: input.fingerprint }
    this.reminders.set(reminderId, record)
    return { record: this.copy(record), replayed: false }
  }
  async list(input: { learnerRef: string; senderRef?: string; senderKind?: 'parent' | 'head_teacher'; after?: ReminderCursor; take: number; receipt?: 'pending' | 'replied' }) {
    return [...this.reminders.values()]
      .filter(item => item.learnerRef === input.learnerRef && (!input.senderRef || item.senderRef === input.senderRef) && (!input.senderKind || item.senderKind === input.senderKind) && (!input.receipt || (input.receipt === 'pending' ? item.receipt === null : item.receipt !== null)))
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt) || b.reminderId - a.reminderId)
      .filter(item => !input.after || item.sentAt < input.after.sentAt || (item.sentAt === input.after.sentAt && item.reminderId < input.after.reminderId))
      .slice(0, input.take).map(value => this.copy(value))
  }
  async count(input: { learnerRef: string; receipt: 'pending' | 'replied' }) {
    return [...this.reminders.values()].filter(item => item.learnerRef === input.learnerRef && (input.receipt === 'pending' ? item.receipt === null : item.receipt !== null)).length
  }
  async reply(input: Parameters<CollaborationReminderStore['reply']>[0]) {
    const id = Number(input.reminderRef.slice('collaboration-reminder:'.length))
    const item = this.reminders.get(id)
    if (!item || item.learnerRef !== input.learnerRef) return null
    if (item.replyKey) {
      if (item.replyKey === input.idempotencyKey && item.replyFingerprint === input.fingerprint) return { record: this.copy(item), replayed: true }
      if (item.replyKey === input.idempotencyKey) throw new LearningCoreError('idempotency_conflict', '回执幂等键冲突')
      throw new LearningCoreError('invalid_state', '协作提醒已经回执')
    }
    item.receipt = input.receipt; item.repliedAt = input.repliedAt; item.replyKey = input.idempotencyKey; item.replyFingerprint = input.fingerprint; item.stateVersion += 1
    return { record: this.copy(item), replayed: false }
  }
  private copy<T>(value: T): T { return JSON.parse(JSON.stringify(value)) }
}
