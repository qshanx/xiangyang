import type { PlanItemAction, PlanItemTarget } from './learning-plan.interface'

/** Pure LearningPlan snapshot validation shared by its persistence readers. */
export function isPlanItemAction(value: unknown): value is PlanItemAction {
  if (typeof value !== 'object' || value === null) return false
  const action = value as { kind?: unknown; target?: unknown }
  return Object.keys(action).length === 2
    && (action.kind === 'enter_task' || action.kind === 'commit_plan_item')
    && isPlanItemTarget(action.target)
}

function isPlanItemTarget(value: unknown): value is PlanItemTarget {
  if (typeof value !== 'object' || value === null) return false
  const target = value as Record<string, unknown>
  if (target.kind === 'teacher_task') return Object.keys(target).length === 2 && isRef(target.taskRef, 'daily-task')
  if (target.kind === 'spaced_retest') {
    return Object.keys(target).length === 4
      && isRef(target.taskRef, 'daily-task')
      && isRef(target.cycleRef, 'learning-evidence')
      && isRef(target.lessonRef, 'lesson')
  }
  if (target.kind === 'course_lesson') return Object.keys(target).length === 2 && isRef(target.lessonRef, 'lesson')
  return target.kind === 'reinforcement_practice'
    && Object.keys(target).length === 4
    && isRef(target.lessonRef, 'lesson')
    && isRef(target.knowledgePointRef, 'knowledge-point')
    && Array.isArray(target.questionRefs)
    && target.questionRefs.length === 3
    && target.questionRefs.every(ref => isRef(ref, 'question'))
    && new Set(target.questionRefs).size === 3
}

function isRef(value: unknown, prefix: string): value is string {
  return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)
}
