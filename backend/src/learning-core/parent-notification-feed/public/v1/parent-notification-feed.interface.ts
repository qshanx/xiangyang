export const PARENT_NOTIFICATION_FEED = Symbol('PARENT_NOTIFICATION_FEED')

export type ParentNotification = {
  occurredAt: string
  source: 'task_reminder' | 'teacher_feedback' | 'periodic_report' | 'collaboration_reminder'
  summary: '学习任务提醒' | '教师已就该任务提供反馈' | '学习报告已更新' | '班主任发出提醒' | '学生已提交回执'
  destination: { kind: 'task_detail' | 'teacher_feedback' | 'periodic_report' }
}
export interface ParentNotificationFeed {
  list(input: { actor: { actorId: `parent:${number}`; role: 'parent' }; learnerRef: `student:${number}`; cursor?: string; context: { requestId: string; correlationId: string; occurredAt: string } }): Promise<{ items: ParentNotification[]; nextCursor: string | null }>
}
