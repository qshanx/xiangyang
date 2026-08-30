import { LearningCoreError } from '../public/v1/errors'
import { readCanonicalNumericLearningRef } from './canonical-learning-ref'

type TutorAnswerOrigin = 'v1' | 'v2'

export type TrustedTutorAnswerIdentityEnsureCommand = {
  learnerRef: string
  sessionRef: string
  messageRef: string
  occurredAt: string
  trace: {
    requestId: string
    correlationId: string
    causationId?: string
  }
}

export type TutorAnswerIdentityEnsureInput = {
  origin: TutorAnswerOrigin
  learnerId: number
  sessionId: number
  messageId: number
  occurredAt: string
  trace: TrustedTutorAnswerIdentityEnsureCommand['trace']
}

export type TutorAnswerIdentityEnsureResult = {
  /** Private persistence id; it is never projected to role-facing callers. */
  identityId?: number
  publicId: string
  learnerId: number
  origin: TutorAnswerOrigin
  sessionId: number
  messageId: number
  identityVersion: number
}

export type TutorAnswerIdentityResolveInput = {
  learnerId: number
  publicId: string
}

export type TutorAnswerIdentityResolveResult = TutorAnswerIdentityEnsureResult

export type TutorAnswerIdentityStore = {
  ensure(input: TutorAnswerIdentityEnsureInput): Promise<TutorAnswerIdentityEnsureResult>
  resolve(input: TutorAnswerIdentityResolveInput): Promise<TutorAnswerIdentityResolveResult | null>
  findV2(input: { learnerId: number; messageId: number }): Promise<TutorAnswerIdentityResolveResult | null>
}

export type TutorAnswerIdentityOutcome = {
  answerRef: string
  identityVersion: number
}

/**
 * LearningUnit-private answer identity owner. It accepts only trusted message
 * provenance and returns an opaque canonical answer reference; it never reads
 * or persists message content, source payloads, or feedback state.
 */
export class TutorAnswerIdentityOwner {
  constructor(private readonly store: TutorAnswerIdentityStore) {}

  async ensureV1(command: TrustedTutorAnswerIdentityEnsureCommand): Promise<TutorAnswerIdentityOutcome> {
    return this.ensure('v1', command)
  }

  async ensureV2(command: TrustedTutorAnswerIdentityEnsureCommand): Promise<TutorAnswerIdentityOutcome> {
    return this.ensure('v2', command)
  }

  /** Resolve a public answer reference without exposing any legacy message identifier. */
  async resolve(command: { learnerRef: string; answerRef: string }): Promise<TutorAnswerIdentityResolveResult> {
    const learnerId = readCanonicalNumericLearningRef(command?.learnerRef, 'student')
    const publicId = readTutorAnswerPublicId(command?.answerRef)
    if (learnerId === null || publicId === null) {
      throw new LearningCoreError('invalid_command', 'AI 回答引用无效')
    }
    const result = await this.store.resolve({ learnerId, publicId })
    if (!result || result.learnerId !== learnerId || !isUuid(result.publicId)
      || !Number.isSafeInteger(result.sessionId) || result.sessionId < 1
      || !Number.isSafeInteger(result.messageId) || result.messageId < 1
      || !Number.isSafeInteger(result.identityVersion) || result.identityVersion < 1
      || (result.origin !== 'v1' && result.origin !== 'v2')) {
      throw new LearningCoreError('not_found', 'AI 回答不存在')
    }
    return result
  }

  /** Private legacy V2 adapter lookup; it is read-only and never backfills an identity. */
  async findV2(command: { learnerRef: string; messageRef: string }): Promise<TutorAnswerIdentityOutcome> {
    const learnerId = readCanonicalNumericLearningRef(command?.learnerRef, 'student')
    const messageId = readCanonicalNumericLearningRef(command?.messageRef, 'student-v2-message')
    if (learnerId === null || messageId === null) {
      throw new LearningCoreError('invalid_command', 'AI 回答引用无效')
    }
    const result = await this.store.findV2({ learnerId, messageId })
    if (!result || result.origin !== 'v2' || result.learnerId !== learnerId || result.messageId !== messageId
      || !isUuid(result.publicId) || !Number.isSafeInteger(result.identityVersion) || result.identityVersion < 1) {
      throw new LearningCoreError('not_found', 'AI 回答不存在')
    }
    return { answerRef: `tutor-answer:${result.publicId}`, identityVersion: result.identityVersion }
  }

  private async ensure(origin: TutorAnswerOrigin, command: TrustedTutorAnswerIdentityEnsureCommand): Promise<TutorAnswerIdentityOutcome> {
    const input = this.validate(origin, command)
    const result = await this.store.ensure(input)
    if (result.origin !== origin || result.learnerId !== input.learnerId || result.sessionId !== input.sessionId
      || result.messageId !== input.messageId || !isUuid(result.publicId)
      || !Number.isSafeInteger(result.identityVersion) || result.identityVersion < 1) {
      throw new LearningCoreError('dependency_unavailable', 'AI 回答身份状态不可用')
    }
    return { answerRef: `tutor-answer:${result.publicId}`, identityVersion: result.identityVersion }
  }

  private validate(origin: TutorAnswerOrigin, command: TrustedTutorAnswerIdentityEnsureCommand): TutorAnswerIdentityEnsureInput {
    const learnerId = readCanonicalNumericLearningRef(command?.learnerRef, 'student')
    const sessionId = readCanonicalNumericLearningRef(command?.sessionRef, `student-${origin}`)
    const messageId = readCanonicalNumericLearningRef(command?.messageRef, `student-${origin}-message`)
    if (learnerId === null || sessionId === null || messageId === null
      || !validTime(command?.occurredAt) || !validTrace(command?.trace)) {
      throw new LearningCoreError('invalid_command', 'AI 回答身份命令无效')
    }
    return { origin, learnerId, sessionId, messageId, occurredAt: command.occurredAt, trace: command.trace }
  }
}

function validTime(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Date.parse(value))
}

function validTrace(value: unknown): value is TrustedTutorAnswerIdentityEnsureCommand['trace'] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const trace = value as Record<string, unknown>
  return text(trace.requestId) && text(trace.correlationId)
    && (trace.causationId === undefined || text(trace.causationId))
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function readTutorAnswerPublicId(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('tutor-answer:')) return null
  const publicId = value.slice('tutor-answer:'.length)
  return isUuid(publicId) ? publicId : null
}
