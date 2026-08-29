/**
 * 仅供 LearningUnit 组合已持久 round binding 的内部 capability。
 * 不从 journey public/v1 或角色 HTTP 导出，避免按任意课时枚举撤权原因。
 */
export const LEARNER_COURSE_GOAL_SOURCE = Symbol('LEARNER_COURSE_GOAL_SOURCE')

export type LearnerCourseGoalSource = {
  readGoalSource(request: { actorRef: string; lessonRef: string }): Promise<{
    lessonRef: string
    courseRef: string
    lessonTitle: string
    contentRefs: string[]
    lessonEligibilityRevision: string
  }>
  /** Internal-only authorized lesson range for deterministic LearningUnit composition. */
  listGoalSources(request: { actorRef: string }): Promise<Array<{
    lessonRef: string
    courseRef: string
    lessonTitle: string
    contentRefs: string[]
    lessonEligibilityRevision: string
    courseIndex: number
    lessonIndex: number
  }>>
  checkBoundSource(request: {
    actorRef: string
    binding: { lessonRef: string; courseRef: string }
  }): Promise<'authorized' | 'revoked' | 'missing'>
}
