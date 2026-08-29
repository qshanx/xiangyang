export type ParentNotificationPreview = {
  summary: '学习任务提醒' | '教师已就该任务提供反馈' | '学习报告已更新' | '班主任发出提醒' | '学生已提交回执'
  occurredAt: string
}

const keys = (value: object) => Object.keys(value).sort().join(',')
const isUtc = (value: unknown): value is string => typeof value === 'string'
  && Number.isFinite(Date.parse(value))
  && new Date(Date.parse(value)).toISOString() === value

const allowedNotifications = new Set([
  'task_reminder|学习任务提醒|task_detail',
  'teacher_feedback|教师已就该任务提供反馈|teacher_feedback',
  'periodic_report|学习报告已更新|periodic_report',
  'collaboration_reminder|班主任发出提醒|task_detail',
  'collaboration_reminder|学生已提交回执|task_detail',
])

/** Keeps only the two fields needed by the Dashboard preview. */
export function decodeParentNotificationFeed(value: unknown): ParentNotificationPreview[] {
  const body = (value as { data?: unknown } | null)?.data ?? value
  if (!body || typeof body !== 'object' || keys(body) !== 'items,nextCursor') throw new Error('parent_notification_feed_invalid')
  const { items, nextCursor } = body as { items?: unknown; nextCursor?: unknown }
  if (!Array.isArray(items) || !(nextCursor === null || typeof nextCursor === 'string')) throw new Error('parent_notification_feed_invalid')

  return items.map(item => {
    if (!item || typeof item !== 'object' || keys(item) !== 'destination,occurredAt,source,summary') throw new Error('parent_notification_item_invalid')
    const notification = item as Record<string, unknown>
    const destination = notification.destination
    if (!destination || typeof destination !== 'object' || keys(destination) !== 'kind' || typeof (destination as Record<string, unknown>).kind !== 'string' || !isUtc(notification.occurredAt)) {
      throw new Error('parent_notification_item_invalid')
    }
    const source = notification.source
    const summary = notification.summary
    const kind = (destination as Record<string, unknown>).kind
    if (typeof source !== 'string' || typeof summary !== 'string' || !allowedNotifications.has(`${source}|${summary}|${kind}`)) throw new Error('parent_notification_item_invalid')
    return { summary: summary as ParentNotificationPreview['summary'], occurredAt: notification.occurredAt }
  })
}
