import type { ActorContext, CommandContext } from '../../../public/v1/learning-unit.interface'

export type CollaborationReminderType = 'start' | 'complete' | 'need_help'
export type CollaborationReminderReceipt = 'acknowledged' | 'starting_now' | 'need_help'
export type CollaborationReminderTask = { taskRef: `daily-task:${number}`; taskType: 'practice' | 'review' | 'lesson' | 'daily'; title: string }
export type CollaborationReminderContext = Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
export type CollaborationReminderRecord = {
  reminderRef: `collaboration-reminder:${number}`
  senderKind: 'parent' | 'head_teacher'
  learnerRef: `student:${number}`
  task: CollaborationReminderTask
  reminderType: CollaborationReminderType
  body: string
  sentAt: string
  receipt: CollaborationReminderReceipt | null
  repliedAt: string | null
}
/** Deliberately independent safe projection: no reminder, learner, task or sender identity leaks. */
export type CollaborationReminderTimelineItem = {
  senderKind: 'parent' | 'head_teacher'
  sentAt: string
  reminderType: CollaborationReminderType
  task: { title: string; destination: 'task_detail' }
  receiptStatus: 'pending' | 'replied'
  receipt?: CollaborationReminderReceipt
  repliedAt?: string
}

/** The only cross-module API for private reminders and safe collaboration projections. */
export interface CollaborationReminder {
  send(input: { actor: ActorContext; learnerRef: `student:${number}`; taskRef: `daily-task:${number}`; reminderType: CollaborationReminderType; body: string; context: CommandContext }): Promise<CollaborationReminderRecord & { replayed: boolean }>
  listInbox(input: { actor: ActorContext; learnerRef: `student:${number}`; cursor?: string; status?: 'requires_response' | 'resolved'; limit?: number; context: CollaborationReminderContext }): Promise<{ items: CollaborationReminderRecord[]; nextCursor: string | null }>
  countInbox(input: { actor: ActorContext; learnerRef: `student:${number}`; context: CollaborationReminderContext }): Promise<{ requiresResponse: number; resolved: number }>
  reply(input: { actor: ActorContext; learnerRef: `student:${number}`; reminderRef: `collaboration-reminder:${number}`; receipt: CollaborationReminderReceipt; context: CommandContext }): Promise<{ reminderRef: string; receipt: CollaborationReminderReceipt; repliedAt: string; replayed: boolean }>
  listOwnOutbox(input: { actor: ActorContext; learnerRef: `student:${number}`; cursor?: string; context: CollaborationReminderContext }): Promise<{ items: CollaborationReminderRecord[]; nextCursor: string | null }>
  listTimeline(input: { actor: ActorContext; learnerRef: `student:${number}`; cursor?: string; context: CollaborationReminderContext }): Promise<{ items: CollaborationReminderTimelineItem[]; nextCursor: string | null }>
  listParentNotificationSafe(input: { actor: { actorId: string; role: 'parent' }; learnerRef: `student:${number}`; cursor?: string; context: CollaborationReminderContext }): Promise<{ items: Array<{ reminderRef: string; kind: 'teacher_reminder_sent' | 'student_reminder_receipt'; task: CollaborationReminderTask; occurredAt: string; receipt?: CollaborationReminderReceipt }>; nextCursor: string | null }>
}
