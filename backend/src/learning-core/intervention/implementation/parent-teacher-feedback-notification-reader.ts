export const PARENT_TEACHER_FEEDBACK_NOTIFICATION_READER = Symbol('PARENT_TEACHER_FEEDBACK_NOTIFICATION_READER')
export type ParentTeacherFeedbackNotification = { sourceIdentity: string; occurredAt: string }
/** Private #23 query: feedback text and raw task identifiers never leave this source owner. */
export interface ParentTeacherFeedbackNotificationReader {
  list(input: { learnerRef: `student:${number}`; asOf: string }): Promise<ParentTeacherFeedbackNotification[]>
}
