import { LearningCoreError } from '../../learning-core/public/v1'
import type { AnimationCommand, AnimationPosition, CatalogClip } from './lesson-animation.types'
export const emptyAnimationPosition = (): AnimationPosition => ({ positionMs: 0, passed: false, attempts: 0 })
export function clampAnimationPosition(clip: CatalogClip, passed: boolean, positionMs: number): number {
  if (!Number.isFinite(positionMs) || positionMs < 0 || positionMs > clip.durationMs) {
    throw new LearningCoreError('invalid_command', '播放位置无效')
  }
  return Math.min(Math.round(positionMs), passed ? clip.durationMs : clip.gateMs)
}
export function reduceAnimationCommand(clip: CatalogClip, saved: AnimationPosition, command: AnimationCommand): AnimationPosition {
  if (command.kind === 'checkpoint' && !clip.checkpoint.options.some(o => o.id === command.optionId)) {
    throw new LearningCoreError('invalid_command', '请选择题目中的选项')
  }
  const correct = command.kind === 'checkpoint' && command.optionId === clip.checkpoint.correctOptionId
  return {
    positionMs: clampAnimationPosition(clip, saved.passed, command.kind === 'progress' ? command.positionMs : saved.positionMs),
    passed: saved.passed || correct,
    attempts: saved.attempts + (command.kind === 'checkpoint' ? 1 : 0),
  }
}
export function validateAnimationCommand(value: unknown): asserts value is AnimationCommand {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  const c = value as Record<string, unknown>
  const keys = ['commandId','catalogVersion','clipId','expectedRevision','kind',c.kind === 'progress' ? 'positionMs' : 'optionId']
  if (Object.keys(c).length !== keys.length || Object.keys(c).some(k => !keys.includes(k))
    || typeof c.commandId !== 'string' || !/^[a-zA-Z0-9:_-]{1,80}$/.test(c.commandId)
    || typeof c.catalogVersion !== 'string' || c.catalogVersion.length > 100 || !c.catalogVersion
    || typeof c.clipId !== 'string' || !/^u1-\d{2}$/.test(c.clipId)
    || !Number.isSafeInteger(c.expectedRevision) || (c.expectedRevision as number) < 0
    || !['progress','checkpoint'].includes(c.kind as string)
    || (c.kind === 'progress' && (typeof c.positionMs !== 'number' || !Number.isFinite(c.positionMs) || c.positionMs < 0))
    || (c.kind === 'checkpoint' && typeof c.optionId !== 'string')) invalid()
}
function invalid(): never { throw new LearningCoreError('invalid_command', '动画进度请求无效') }
