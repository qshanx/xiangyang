import request from './request'

export type CollaborationReceipt = 'acknowledged' | 'starting_now' | 'need_help'
export type CollaborationTimelineItem = {
  senderKind: 'parent' | 'head_teacher'
  reminderType: 'start' | 'complete' | 'need_help'
  taskTitle: string
  receipt: CollaborationReceipt | null
  sentAt: string
  repliedAt: string | null
}
export type StudentCollaborationInboxItem = CollaborationTimelineItem & { reminderRef: string; body: string }

const commandHeaders = () => {
  const requestId = globalThis.crypto?.randomUUID?.() || `collaboration-${Date.now()}`
  return { 'x-request-id': requestId, 'x-correlation-id': requestId, 'idempotency-key': requestId }
}

export async function getStudentCollaborationInbox(): Promise<StudentCollaborationInboxItem[]> {
  return decodeInbox(await request.get('/student/collaboration-reminders/inbox'))
}

export async function replyToCollaborationReminder(reminderRef: string, receipt: CollaborationReceipt): Promise<void> {
  const id = /^collaboration-reminder:([1-9]\d*)$/.exec(reminderRef)?.[1]
  if (!id) throw new Error('collaboration_reminder_ref_invalid')
  await request.patch(`/student/collaboration-reminders/${id}/receipt`, { receipt }, { headers: commandHeaders() })
}

export async function sendParentCollaborationReminder(childId: number, taskId: number, input: { reminderType: 'start' | 'complete' | 'need_help'; body: string }): Promise<void> {
  await request.post(`/parent/children/${positive(childId)}/collaboration-reminders/tasks/${positive(taskId)}`, input, { headers: commandHeaders() })
}

export async function getParentCollaborationTimeline(childId: number): Promise<CollaborationTimelineItem[]> {
  return decodeTimeline(await request.get(`/parent/children/${positive(childId)}/collaboration-reminders/timeline`))
}

export async function sendTeacherCollaborationReminder(studentId: number, taskId: number, input: { reminderType: 'start' | 'complete' | 'need_help'; body: string }): Promise<void> {
  await request.post(`/teacher/students/${positive(studentId)}/collaboration-reminders/tasks/${positive(taskId)}`, input, { headers: commandHeaders() })
}

export async function getTeacherCollaborationTimeline(studentId: number): Promise<CollaborationTimelineItem[]> {
  return decodeTimeline(await request.get(`/teacher/students/${positive(studentId)}/collaboration-reminders/timeline`))
}

function positive(value: number): number { if (!Number.isSafeInteger(value) || value < 1) throw new Error('collaboration_reminder_id_invalid'); return value }
function payload(value: unknown): unknown { return value && typeof value === 'object' && 'data' in value ? (value as { data: unknown }).data : value }
function decodeInbox(value: unknown): StudentCollaborationInboxItem[] {
  const data = payload(value)
  if (!record(data) || !Array.isArray(data.items)) throw new Error('collaboration_inbox_invalid')
  return data.items.map(item => {
    if (!record(item) || !ref(item.reminderRef) || typeof item.body !== 'string') throw new Error('collaboration_inbox_item_invalid')
    return { reminderRef: item.reminderRef, body: item.body, ...decodeRecord(item) }
  })
}
function decodeTimeline(value: unknown): CollaborationTimelineItem[] {
  const data = payload(value)
  if (!record(data) || !Array.isArray(data.items)) throw new Error('collaboration_timeline_invalid')
  return data.items.map(item => {
    if (!record(item) || !record(item.task) || typeof item.task.title !== 'string' || (item.receiptStatus !== 'pending' && item.receiptStatus !== 'replied')) throw new Error('collaboration_timeline_item_invalid')
    return { senderKind: item.senderKind === 'parent' ? 'parent' : requiredHeadTeacher(item.senderKind), reminderType: type(item.reminderType), taskTitle: item.task.title, receipt: item.receiptStatus === 'pending' ? null : receipt(item.receipt), sentAt: utc(item.sentAt), repliedAt: item.receiptStatus === 'pending' ? null : utc(item.repliedAt) }
  })
}
function decodeRecord(item: Record<string, unknown>): Omit<StudentCollaborationInboxItem, 'reminderRef' | 'body'> {
  if (!record(item.task) || typeof item.task.title !== 'string') throw new Error('collaboration_record_task_invalid')
  return { senderKind: item.senderKind === 'parent' ? 'parent' : requiredHeadTeacher(item.senderKind), reminderType: type(item.reminderType), taskTitle: item.task.title, receipt: item.receipt === null ? null : receipt(item.receipt), sentAt: utc(item.sentAt), repliedAt: item.repliedAt === null ? null : utc(item.repliedAt) }
}
function requiredHeadTeacher(value: unknown): 'head_teacher' { if (value !== 'head_teacher') throw new Error('collaboration_sender_invalid'); return value }
function type(value: unknown): 'start' | 'complete' | 'need_help' { if (value === 'start' || value === 'complete' || value === 'need_help') return value; throw new Error('collaboration_type_invalid') }
function receipt(value: unknown): CollaborationReceipt { if (value === 'acknowledged' || value === 'starting_now' || value === 'need_help') return value; throw new Error('collaboration_receipt_invalid') }
function utc(value: unknown): string { if (typeof value !== 'string' || new Date(value).toISOString() !== value) throw new Error('collaboration_time_invalid'); return value }
function ref(value: unknown): value is string { return typeof value === 'string' && /^collaboration-reminder:[1-9]\d*$/.test(value) }
function record(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value) }
