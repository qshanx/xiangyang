import { LearningCoreError } from '../../public/v1/errors'

export type ClassTeachingReviewMode = 'off' | 'shadow' | 'enabled'

/** #24 stays dark by default; shadow is limited to explicitly configured test teachers. */
export function classTeachingReviewMode(value = process.env.CLASS_TEACHING_REVIEW_MODE): ClassTeachingReviewMode {
  return value === 'shadow' || value === 'enabled' ? value : 'off'
}

/** Automation is separately dark by default from teacher-facing class review. */
export function classTeachingReviewAutomationMode(value = process.env.CLASS_TEACHING_REVIEW_AUTOMATION_MODE): ClassTeachingReviewMode {
  return value === 'shadow' || value === 'enabled' ? value : 'off'
}

export function classTeachingReviewAutomationShadowAllowlist(value = process.env.CLASS_TEACHING_REVIEW_AUTOMATION_SHADOW_ALLOWLIST): Set<`class:${number}`> {
  if (typeof value !== 'string') return new Set()
  return new Set(value.split(',').map(item => item.trim()).filter((item): item is `class:${number}` => /^class:[1-9]\d*$/.test(item)))
}

export function requireClassTeachingReviewMode(actorRef?: string): ClassTeachingReviewMode {
  const mode = classTeachingReviewMode()
  if (mode === 'off' || (mode === 'shadow' && !classTeachingReviewShadowAllowlist().has(actorRef ?? ''))) {
    throw new LearningCoreError('feature_disabled', '班级教学复盘尚未启用')
  }
  return mode
}

/** Workers may process only jobs that the current rollout mode could have exposed. */
export function canProcessClassTeachingReviewJob(teacherRef?: string): boolean {
  const mode = classTeachingReviewMode()
  return mode === 'enabled' || (mode === 'shadow' && classTeachingReviewShadowAllowlist().has(teacherRef ?? ''))
}

export function classTeachingReviewShadowAllowlist(value = process.env.CLASS_TEACHING_REVIEW_SHADOW_ALLOWLIST): ReadonlySet<string> {
  if (typeof value !== 'string') return new Set()
  return new Set(value.split(',').map(item => item.trim()).filter(item => /^teacher:[1-9]\d*$/.test(item)))
}
