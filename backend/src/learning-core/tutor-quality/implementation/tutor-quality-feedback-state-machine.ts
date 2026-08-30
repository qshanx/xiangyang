import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'

const ratings = ['helpful', 'not_helpful'] as const
const categories = [
  'ANSWER_INCORRECT',
  'CHAPTER_PAGE_WRONG',
  'SOURCE_WRONG',
  'INCOMPLETE',
  'IRRELEVANT',
  'OTHER',
] as const

export type TutorQualityFeedbackReviewStatus = 'pending' | 'accepted' | 'dismissed' | 'not_required'

export type TutorQualityFeedbackAggregate = {
  rating: typeof ratings[number]
  category: typeof categories[number] | null
  detail: string | null
  correction: string | null
  reviewStatus: TutorQualityFeedbackReviewStatus
  revisionVersion: number
  stateVersion: number
  payloadFingerprint: string
}

export type SubmitTutorQualityFeedbackPolicyCommand = {
  rating: typeof ratings[number]
  category?: typeof categories[number]
  detail?: string
  correction?: string
  expectedStateVersion?: number
}

export type ReviewTutorQualityFeedbackPolicyCommand = {
  reviewStatus: 'accepted' | 'dismissed'
  expectedStateVersion: number
}

/**
 * Private, side-effect-free policy for one canonical feedback aggregate.
 * It intentionally carries only learner-provided feedback fields: no answer,
 * question, source, attachment, Evidence, or authorization information.
 */
export class TutorQualityFeedbackStateMachine {
  submit(
    current: TutorQualityFeedbackAggregate | null,
    command: SubmitTutorQualityFeedbackPolicyCommand,
  ): TutorQualityFeedbackAggregate {
    const payload = normalizeSubmit(command)
    if (current === null) {
      if (command.expectedStateVersion !== undefined) invalidState()
      return {
        ...payload,
        reviewStatus: payload.rating === 'not_helpful' ? 'pending' : 'not_required',
        revisionVersion: 1,
        stateVersion: 1,
      }
    }
    assertAggregate(current)
    requireExpectedVersion(command.expectedStateVersion, current.stateVersion)
    if (current.payloadFingerprint === payload.payloadFingerprint) return clone(current)
    return {
      ...payload,
      reviewStatus: payload.rating === 'not_helpful' ? 'pending' : 'not_required',
      revisionVersion: current.revisionVersion + 1,
      stateVersion: current.stateVersion + 1,
    }
  }

  review(
    current: TutorQualityFeedbackAggregate,
    command: ReviewTutorQualityFeedbackPolicyCommand,
  ): TutorQualityFeedbackAggregate {
    assertAggregate(current)
    assertReviewCommand(command)
    requireExpectedVersion(command.expectedStateVersion, current.stateVersion)
    if (current.reviewStatus === command.reviewStatus) return clone(current)
    if (current.reviewStatus !== 'pending') invalidState()
    return {
      rating: current.rating,
      category: current.category,
      detail: current.detail,
      correction: current.correction,
      reviewStatus: command.reviewStatus,
      revisionVersion: current.revisionVersion,
      stateVersion: current.stateVersion + 1,
      payloadFingerprint: current.payloadFingerprint,
    }
  }
}

function normalizeSubmit(command: SubmitTutorQualityFeedbackPolicyCommand) {
  if (!command || typeof command !== 'object'
    || !hasOnlyKeys(command, ['rating', 'category', 'detail', 'correction', 'expectedStateVersion'])
    || !ratings.includes(command.rating)
    || !optionalVersion(command.expectedStateVersion)) {
    invalidCommand()
  }
  if (command.rating === 'helpful') {
    if (command.category !== undefined || command.detail !== undefined || command.correction !== undefined) invalidCommand()
    return payload('helpful', null, null, null)
  }
  if (!categories.includes(command.category as typeof categories[number])) invalidCommand()
  return payload(
    'not_helpful',
    command.category as typeof categories[number],
    optionalText(command.detail, 1000),
    optionalText(command.correction, 2000),
  )
}

function payload(
  rating: typeof ratings[number],
  category: typeof categories[number] | null,
  detail: string | null,
  correction: string | null,
) {
  return {
    rating,
    category,
    detail,
    correction,
    payloadFingerprint: createHash('sha256').update(JSON.stringify({
      version: 'tutor-quality-feedback-policy.v1', rating, category, detail, correction,
    })).digest('hex'),
  }
}

function assertReviewCommand(command: ReviewTutorQualityFeedbackPolicyCommand): void {
  if (!command || typeof command !== 'object'
    || !hasExactKeys(command, ['reviewStatus', 'expectedStateVersion'])
    || (command.reviewStatus !== 'accepted' && command.reviewStatus !== 'dismissed')
    || !version(command.expectedStateVersion)) {
    invalidCommand()
  }
}

function assertAggregate(value: TutorQualityFeedbackAggregate): void {
  if (!value || typeof value !== 'object'
    || !hasExactKeys(value, ['rating', 'category', 'detail', 'correction', 'reviewStatus', 'revisionVersion', 'stateVersion', 'payloadFingerprint'])
    || !ratings.includes(value.rating)
    || (value.category !== null && !categories.includes(value.category))
    || !nullableText(value.detail, 1000)
    || !nullableText(value.correction, 2000)
    || !['pending', 'accepted', 'dismissed', 'not_required'].includes(value.reviewStatus)
    || !version(value.revisionVersion)
    || !version(value.stateVersion)
    || typeof value.payloadFingerprint !== 'string'
    || !/^[a-f0-9]{64}$/.test(value.payloadFingerprint)) {
    invalidState()
  }
  const expected = payload(value.rating, value.category, value.detail, value.correction)
  if (expected.payloadFingerprint !== value.payloadFingerprint
    || (value.rating === 'helpful' && (value.category !== null || value.detail !== null || value.correction !== null || value.reviewStatus !== 'not_required'))
    || (value.rating === 'not_helpful' && (value.category === null || value.reviewStatus === 'not_required'))) {
    invalidState()
  }
}

function optionalText(value: unknown, maxCodePoints: number): string | null {
  if (value === undefined) return null
  if (typeof value !== 'string') invalidCommand()
  const normalized = value.normalize('NFC').trim()
  if (!normalized) return null
  if ([...normalized].length > maxCodePoints) invalidCommand()
  return normalized
}

function nullableText(value: unknown, maxCodePoints: number): value is string | null {
  return value === null || (typeof value === 'string' && value === value.normalize('NFC').trim() && value.length > 0 && [...value].length <= maxCodePoints)
}

function requireExpectedVersion(expected: unknown, actual: number): void {
  if (!version(expected) || expected !== actual) invalidState()
}

function optionalVersion(value: unknown): boolean {
  return value === undefined || version(value)
}

function version(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1
}

function clone(value: TutorQualityFeedbackAggregate): TutorQualityFeedbackAggregate {
  return {
    rating: value.rating,
    category: value.category,
    detail: value.detail,
    correction: value.correction,
    reviewStatus: value.reviewStatus,
    revisionVersion: value.revisionVersion,
    stateVersion: value.stateVersion,
    payloadFingerprint: value.payloadFingerprint,
  }
}

function hasOnlyKeys(value: object, allowed: readonly string[]): boolean {
  return Object.keys(value).every(key => allowed.includes(key))
}

function hasExactKeys(value: object, expected: readonly string[]): boolean {
  const keys = Object.keys(value)
  return keys.length === expected.length && expected.every(key => Object.prototype.hasOwnProperty.call(value, key))
}

function invalidCommand(): never {
  throw new LearningCoreError('invalid_command', 'AI 回答反馈输入无效')
}

function invalidState(): never {
  throw new LearningCoreError('invalid_state', 'AI 回答反馈状态已更新，请刷新后重试')
}
