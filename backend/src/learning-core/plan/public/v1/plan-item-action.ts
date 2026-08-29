import type { PlanItemAction, PlanItemTarget } from './learning-plan.interface'

/** Pure LearningPlan snapshot validation shared by its persistence readers. */
export function isPlanItemAction(value: unknown): value is PlanItemAction {
  return decodePlanItemAction(value) !== null
}

/**
 * 存量 JSON 中的三题 reinforcement target 不再是可执行语义；在读边界显式
 * 归一成 retired，确保它不会再回到旧的三题任务 writer。
 */
export function decodePlanItemAction(value: unknown): PlanItemAction | null {
  if (typeof value !== 'object' || value === null) return null
  const action = value as { kind?: unknown; target?: unknown }
  if (Object.keys(action).length !== 2
    || (action.kind !== 'enter_task' && action.kind !== 'commit_plan_item')) return null
  const target = decodePlanItemTarget(action.target)
  return target ? { kind: action.kind, target } : null
}

function decodePlanItemTarget(value: unknown): PlanItemTarget | null {
  if (typeof value !== 'object' || value === null) return null
  const target = value as Record<string, unknown>
  if (target.kind === 'teacher_task') return Object.keys(target).length === 2 && isRef(target.taskRef, 'daily-task')
    ? { kind: 'teacher_task', taskRef: target.taskRef } : null
  if (target.kind === 'spaced_retest') {
    return Object.keys(target).length === 4
      && isRef(target.taskRef, 'daily-task')
      && isRef(target.cycleRef, 'learning-evidence')
      && isRef(target.lessonRef, 'lesson')
      ? { kind: 'spaced_retest', taskRef: target.taskRef, cycleRef: target.cycleRef, lessonRef: target.lessonRef } : null
  }
  if (target.kind === 'course_lesson') return Object.keys(target).length === 2 && isRef(target.lessonRef, 'lesson')
    ? { kind: 'course_lesson', lessonRef: target.lessonRef } : null
  if (target.kind === 'reinforcement_practice'
    && Object.keys(target).length === 4
    && isRef(target.lessonRef, 'lesson')
    && isRef(target.chapterRef, 'chapter')
    && isRef(target.knowledgePointRef, 'knowledge-point')) {
    return { kind: 'reinforcement_practice', lessonRef: target.lessonRef, chapterRef: target.chapterRef, knowledgePointRef: target.knowledgePointRef }
  }
  if (target.kind === 'reinforcement_practice'
    && Object.keys(target).length === 4
    && isRef(target.lessonRef, 'lesson')
    && isRef(target.knowledgePointRef, 'knowledge-point')
    && Array.isArray(target.questionRefs)
    && target.questionRefs.length === 3
    && target.questionRefs.every(ref => isRef(ref, 'question'))
    && new Set(target.questionRefs).size === 3) {
    return { kind: 'reinforcement_practice_retired', lessonRef: target.lessonRef, knowledgePointRef: target.knowledgePointRef }
  }
  if (target.kind === 'reinforcement_practice_retired') return Object.keys(target).length === 3
    && isRef(target.lessonRef, 'lesson') && isRef(target.knowledgePointRef, 'knowledge-point')
    ? { kind: 'reinforcement_practice_retired', lessonRef: target.lessonRef, knowledgePointRef: target.knowledgePointRef } : null
  return null
}

function isRef(value: unknown, prefix: string): value is string {
  return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)
}
