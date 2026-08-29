import { readonly, ref, type DeepReadonly, type Ref } from 'vue'
import { captureSessionEpoch, isSessionEpochCurrent, subscribeSessionEpoch } from './auth-session.ts'

export type StudentCollaborationReminder = {
  senderKind: 'parent' | 'head_teacher'
  reminderType: 'start' | 'complete' | 'need_help'
  taskTitle: string
  body: string
  sentAt: string
  receiptStatus: 'pending' | 'replied'
}

export type StudentCollaborationReminderInboxState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; items: readonly StudentCollaborationReminder[] }

export type StudentCollaborationReminderInboxResource = {
  state: DeepReadonly<Ref<StudentCollaborationReminderInboxState>>
  refresh(): void
  dispose(): void
}

export function createStudentCollaborationReminderInboxResource(
  load: () => Promise<unknown>,
): StudentCollaborationReminderInboxResource {
  const state = ref<StudentCollaborationReminderInboxState>({ status: 'loading' })
  let run = 0

  function refresh() {
    const current = ++run
    const epoch = captureSessionEpoch()
    state.value = { status: 'loading' }
    void load().then(value => {
      const items = decodeInbox(value)
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'loaded', items }
    }).catch(() => {
      if (current !== run || !isSessionEpochCurrent(epoch)) return
      state.value = { status: 'failed' }
    })
  }

  function invalidate() {
    run += 1
    state.value = { status: 'failed' }
  }

  const unsubscribe = subscribeSessionEpoch(invalidate)
  return { state: readonly(state), refresh, dispose: unsubscribe }
}

function decodeInbox(value: unknown): StudentCollaborationReminder[] {
  if (!isRecord(value) || !exactKeys(value, ['items', 'nextCursor']) || !Array.isArray(value.items)
    || !(typeof value.nextCursor === 'string' || value.nextCursor === null)) {
    throw new Error('student_collaboration_reminder_inbox_invalid')
  }
  return value.items.map(decodeReminder)
}

function decodeReminder(value: unknown): StudentCollaborationReminder {
  if (!isRecord(value) || !exactKeys(value, [
    'body', 'learnerRef', 'parentRef', 'receipt', 'reminderRef', 'reminderType', 'repliedAt', 'senderKind', 'sentAt', 'task',
  ]) || !validReminderRef(value.reminderRef) || !validLearnerRef(value.learnerRef) || !validSenderRef(value.parentRef)
    || (value.senderKind !== 'parent' && value.senderKind !== 'head_teacher')
    || (value.reminderType !== 'start' && value.reminderType !== 'complete' && value.reminderType !== 'need_help')
    || typeof value.body !== 'string' || value.body.length < 1 || value.body.length > 300 || !utc(value.sentAt)
    || !(value.receipt === null || value.receipt === 'acknowledged' || value.receipt === 'starting_now' || value.receipt === 'need_help')
    || !(value.repliedAt === null || utc(value.repliedAt)) || !isTask(value.task)) {
    throw new Error('student_collaboration_reminder_invalid_item')
  }
  return {
    senderKind: value.senderKind,
    reminderType: value.reminderType,
    taskTitle: value.task.title,
    body: value.body,
    sentAt: value.sentAt,
    receiptStatus: value.receipt === null ? 'pending' : 'replied',
  }
}

function isTask(value: unknown): value is { taskRef: string; taskType: string; title: string } {
  return isRecord(value) && exactKeys(value, ['taskRef', 'taskType', 'title'])
    && typeof value.taskRef === 'string' && /^daily-task:[1-9]\d*$/.test(value.taskRef)
    && typeof value.taskType === 'string' && ['practice', 'review', 'lesson', 'daily'].includes(value.taskType)
    && typeof value.title === 'string' && value.title.length > 0 && value.title.length <= 300
}

function validReminderRef(value: unknown): value is string { return typeof value === 'string' && /^collaboration-reminder:[1-9]\d*$/.test(value) }
function validLearnerRef(value: unknown): value is string { return typeof value === 'string' && /^student:[1-9]\d*$/.test(value) }
function validSenderRef(value: unknown): value is string { return typeof value === 'string' && /^(parent|teacher):[1-9]\d*$/.test(value) }
function utc(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function exactKeys(value: Record<string, unknown>, keys: string[]) {
  const actual = Object.keys(value).sort()
  return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index])
}
