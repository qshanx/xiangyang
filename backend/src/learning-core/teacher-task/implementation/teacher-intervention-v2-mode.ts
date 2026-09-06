import { LearningCoreError } from '../../public/v1/errors'

export type TeacherInterventionV2Mode = 'off' | 'shadow' | 'enabled'

export function teacherInterventionV2Mode(value = process.env.TEACHER_INTERVENTION_V2_MODE): TeacherInterventionV2Mode {
  return value === 'off' || value === 'shadow' ? value : 'enabled'
}

/** The teacher/class authorization fence is mandatory; deployment defaults to the enabled product path. */
export function requireTeacherInterventionV2Mode(actorRef?: string): TeacherInterventionV2Mode {
  const mode = teacherInterventionV2Mode()
  const shadowAllowed = mode === 'shadow'
    && typeof actorRef === 'string'
    && shadowAllowlist().has(actorRef)
  if (mode === 'off' || (mode === 'shadow' && !shadowAllowed)) {
    throw new LearningCoreError('feature_disabled', '教师任务验证链尚未启用')
  }
  return mode
}

/** #43 的班级批次读模型与 #23 命令链独立切流，缺失或非法配置一律不暴露 V2。 */
export function requireTeacherTaskBatchWorklistV2Mode(value = process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE): void {
  if (value === 'off' || value === 'shadow') {
    throw new LearningCoreError('dependency_unavailable', '教师任务批次清单尚未启用')
  }
}

/** Shadow keeps the public worklist on its V1 contract and is opt-in per teacher. */
export function shouldShadowTeacherTaskBatchWorklist(actorRef: string, value = process.env.TEACHER_TASK_BATCH_WORKLIST_V2_MODE): boolean {
  return value === 'shadow' && teacherTaskWorklistShadowAllowlist().has(actorRef)
}

function teacherTaskWorklistShadowAllowlist(value = process.env.TEACHER_TASK_BATCH_WORKLIST_SHADOW_ALLOWLIST): Set<string> {
  if (typeof value !== 'string') return new Set()
  return new Set(value.split(',').map(item => item.trim()).filter(item => /^teacher:[1-9]\d*$/.test(item)))
}

function shadowAllowlist(value = process.env.TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST): Set<string> {
  if (typeof value !== 'string') return new Set()
  return new Set(value.split(',').map(item => item.trim()).filter(item => (
    /^(?:teacher|student|parent):[1-9]\d*$/.test(item)
  )))
}
