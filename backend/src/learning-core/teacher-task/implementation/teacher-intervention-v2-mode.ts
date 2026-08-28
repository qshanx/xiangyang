import { LearningCoreError } from '../../public/v1/errors'

export type TeacherInterventionV2Mode = 'off' | 'shadow' | 'enabled'

export function teacherInterventionV2Mode(value = process.env.TEACHER_INTERVENTION_V2_MODE): TeacherInterventionV2Mode {
  return value === 'shadow' || value === 'enabled' ? value : 'off'
}

/** New #23 surfaces fail closed until enabled or explicitly allowlisted in shadow. */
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

function shadowAllowlist(value = process.env.TEACHER_INTERVENTION_V2_SHADOW_ALLOWLIST): Set<string> {
  if (typeof value !== 'string') return new Set()
  return new Set(value.split(',').map(item => item.trim()).filter(item => (
    /^(?:teacher|student|parent):[1-9]\d*$/.test(item)
  )))
}
