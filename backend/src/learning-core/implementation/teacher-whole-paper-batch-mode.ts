import { LearningCoreError } from '../public/v1'

export type TeacherWholePaperBatchMode = 'off' | 'shadow' | 'enabled'

/** Kept separate from older teacher experiments: each batch endpoint opts in. */
export function teacherWholePaperBatchMode(value = process.env.TEACHER_WHOLE_PAPER_BATCH_MODE): TeacherWholePaperBatchMode {
  return value === 'shadow' || value === 'enabled' ? value : 'off'
}

export function requireTeacherWholePaperBatchMode(
  actorRef: string,
  operation: 'create' | 'upload' | 'read',
  now = new Date(),
): TeacherWholePaperBatchMode {
  const mode = teacherWholePaperBatchMode()
  const activatedAt = activationTime()
  const allowed = mode === 'enabled' || (mode === 'shadow' && shadowAllowlist().has(actorRef))
  if (!allowed || !activatedAt || now.getTime() < activatedAt.getTime()) {
    throw new LearningCoreError('feature_disabled', `整卷试卷批次${operation}尚未启用`)
  }
  return mode
}

function shadowAllowlist(value = process.env.TEACHER_WHOLE_PAPER_BATCH_SHADOW_ALLOWLIST): Set<string> {
  if (typeof value !== 'string') return new Set()
  return new Set(value.split(',').map(item => item.trim()).filter(item => /^teacher:[1-9]\d*$/.test(item)))
}

function activationTime(value = process.env.TEACHER_WHOLE_PAPER_BATCH_ACTIVATED_AT): Date | undefined {
  // An explicit activation time is required: an accidentally enabled variable
  // must not turn a dark feature on at process boot.
  if (typeof value !== 'string' || !value) return undefined
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) || parsed.toISOString() !== value ? undefined : parsed
}
