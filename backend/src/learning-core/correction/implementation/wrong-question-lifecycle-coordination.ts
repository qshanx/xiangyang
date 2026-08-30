import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

/**
 * Private durable-work contract for legacy graders while their WrongQuestion
 * facts and the canonical lifecycle still have separate transactions.
 *
 * `wrongQuestionRef` is deliberately absent from the prepared intent. It is
 * accepted only after the facts transaction has committed and returned the
 * actual row reference; callers must never reserve or manufacture one.
 */
export type WrongQuestionLifecycleCoordinationIntent =
  | {
    kind: 'occurrence'
    learnerRef: string
    questionRef: string
    source: { type: 'practice' | 'reinforcement_cycle' | 'task'; ref: string }
    idempotencyKey: string
    occurredAt: string
  }
  | {
    kind: 'correction'
    learnerRef: string
    questionRef: string
    source: { type: 'wrong_question'; ref: string }
    correct: boolean
    idempotencyKey: string
    occurredAt: string
  }

export type WrongQuestionLifecycleCoordinationPhase =
  | 'prepare'
  | 'facts_committed'
  | 'lifecycle_committed'
  | 'completed'

export type WrongQuestionLifecycleCoordinationReceipt = {
  intent: WrongQuestionLifecycleCoordinationIntent
  businessFingerprint: string
  phase: WrongQuestionLifecycleCoordinationPhase
  wrongQuestionRef?: string
}

export type WrongQuestionLifecycleCoordinationNextAction =
  | { type: 'commit_facts' }
  | { type: 'commit_lifecycle'; wrongQuestionRef: string }
  | { type: 'complete'; wrongQuestionRef: string }
  | { type: 'none'; wrongQuestionRef: string }

export function prepareWrongQuestionLifecycleCoordination(
  intent: WrongQuestionLifecycleCoordinationIntent,
): WrongQuestionLifecycleCoordinationReceipt {
  assertIntent(intent)
  return {
    intent: cloneIntent(intent),
    businessFingerprint: wrongQuestionLifecycleBusinessFingerprint(intent),
    phase: 'prepare',
  }
}

/** A durable store calls this before returning an existing idempotency receipt. */
export function replayWrongQuestionLifecycleCoordination(
  receipt: WrongQuestionLifecycleCoordinationReceipt,
  intent: WrongQuestionLifecycleCoordinationIntent,
): WrongQuestionLifecycleCoordinationReceipt {
  assertReceipt(receipt)
  assertIntent(intent)
  if (receipt.businessFingerprint !== wrongQuestionLifecycleBusinessFingerprint(intent)) {
    throw new LearningCoreError('idempotency_conflict', '错题生命周期协调幂等键已用于不同业务输入')
  }
  return cloneReceipt(receipt)
}

/** Only the already-committed facts transaction may supply this real row ref. */
export function factsCommittedWrongQuestionLifecycleCoordination(
  receipt: WrongQuestionLifecycleCoordinationReceipt,
  wrongQuestionRef: string,
): WrongQuestionLifecycleCoordinationReceipt {
  assertReceipt(receipt)
  if (receipt.phase !== 'prepare') invalidState()
  if (!isCanonicalNumericLearningRef(wrongQuestionRef, 'wrong-question')) invalidState()
  const clean = cloneReceipt(receipt)
  return {
    intent: clean.intent,
    businessFingerprint: clean.businessFingerprint,
    phase: 'facts_committed',
    wrongQuestionRef,
  }
}

export function lifecycleCommittedWrongQuestionLifecycleCoordination(
  receipt: WrongQuestionLifecycleCoordinationReceipt,
): WrongQuestionLifecycleCoordinationReceipt {
  assertReceipt(receipt)
  if (receipt.phase !== 'facts_committed') invalidState()
  const clean = cloneReceipt(receipt)
  return {
    intent: clean.intent,
    businessFingerprint: clean.businessFingerprint,
    phase: 'lifecycle_committed',
    wrongQuestionRef: clean.wrongQuestionRef,
  }
}

export function completeWrongQuestionLifecycleCoordination(
  receipt: WrongQuestionLifecycleCoordinationReceipt,
): WrongQuestionLifecycleCoordinationReceipt {
  assertReceipt(receipt)
  if (receipt.phase !== 'lifecycle_committed') invalidState()
  const clean = cloneReceipt(receipt)
  return {
    intent: clean.intent,
    businessFingerprint: clean.businessFingerprint,
    phase: 'completed',
    wrongQuestionRef: clean.wrongQuestionRef,
  }
}

/** Deterministic crash recovery; no phase is skipped and no facts are re-read here. */
export function nextWrongQuestionLifecycleCoordinationAction(
  receipt: WrongQuestionLifecycleCoordinationReceipt,
): WrongQuestionLifecycleCoordinationNextAction {
  assertReceipt(receipt)
  switch (receipt.phase) {
    case 'prepare':
      return { type: 'commit_facts' }
    case 'facts_committed':
      return { type: 'commit_lifecycle', wrongQuestionRef: receipt.wrongQuestionRef! }
    case 'lifecycle_committed':
      return { type: 'complete', wrongQuestionRef: receipt.wrongQuestionRef! }
    case 'completed':
      return { type: 'none', wrongQuestionRef: receipt.wrongQuestionRef! }
  }
}

export function wrongQuestionLifecycleBusinessFingerprint(
  intent: WrongQuestionLifecycleCoordinationIntent,
): string {
  assertIntent(intent)
  return createHash('sha256').update(JSON.stringify({
    version: 'wrong-question-lifecycle-coordination.v1',
    kind: intent.kind,
    learnerRef: intent.learnerRef,
    questionRef: intent.questionRef,
    sourceType: intent.source.type,
    sourceRef: intent.source.ref,
    ...(intent.kind === 'correction' ? { correct: intent.correct } : {}),
    idempotencyKey: intent.idempotencyKey,
    occurredAt: intent.occurredAt,
  })).digest('hex')
}

function assertReceipt(receipt: WrongQuestionLifecycleCoordinationReceipt): void {
  if (!receipt || typeof receipt !== 'object') invalidState()
  const keys = receipt.phase === 'prepare'
    ? ['intent', 'businessFingerprint', 'phase']
    : ['intent', 'businessFingerprint', 'phase', 'wrongQuestionRef']
  if (!hasExactKeys(receipt, keys)) invalidState()
  try {
    assertIntent(receipt.intent)
  } catch {
    invalidState()
  }
  if (!isHash(receipt.businessFingerprint)
    || receipt.businessFingerprint !== wrongQuestionLifecycleBusinessFingerprint(receipt.intent)
    || !['prepare', 'facts_committed', 'lifecycle_committed', 'completed'].includes(receipt.phase)) {
    invalidState()
  }
  const hasWrongQuestionRef = receipt.wrongQuestionRef !== undefined
  if (receipt.phase === 'prepare') {
    if (hasWrongQuestionRef) invalidState()
    return
  }
  if (!isCanonicalNumericLearningRef(receipt.wrongQuestionRef, 'wrong-question')) invalidState()
}

function assertIntent(intent: WrongQuestionLifecycleCoordinationIntent): void {
  const keys = intent?.kind === 'occurrence'
    ? ['kind', 'learnerRef', 'questionRef', 'source', 'idempotencyKey', 'occurredAt']
    : intent?.kind === 'correction'
      ? ['kind', 'learnerRef', 'questionRef', 'source', 'correct', 'idempotencyKey', 'occurredAt']
      : []
  if (!intent || typeof intent !== 'object'
    || !hasExactKeys(intent, keys)
    || !isCanonicalNumericLearningRef(intent.learnerRef, 'student')
    || !isCanonicalNumericLearningRef(intent.questionRef, 'question')
    || !isSource(intent.source)
    || !isIdempotencyKey(intent.idempotencyKey)
    || !isIsoDate(intent.occurredAt)) {
    throw new LearningCoreError('invalid_command', '错题生命周期协调输入无效')
  }
  if (intent.kind === 'occurrence') {
    if (!['practice', 'reinforcement_cycle', 'task'].includes(intent.source.type)) invalidCommand()
    return
  }
  if (intent.kind !== 'correction' || intent.source.type !== 'wrong_question' || typeof intent.correct !== 'boolean') {
    invalidCommand()
  }
}

function isSource(value: unknown): value is { type: string; ref: string } {
  if (!value || typeof value !== 'object') return false
  const source = value as { type?: unknown; ref?: unknown }
  return hasExactKeys(source, ['type', 'ref'])
    && typeof source.type === 'string'
    && typeof source.ref === 'string'
    && source.ref.length > 0
    && source.ref.length <= 200
    && source.ref.trim() === source.ref
    && !/[\u0000-\u001F\u007F]/.test(source.ref)
}

function isIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= 100
    && value.trim() === value
    && !/[\u0000-\u001F\u007F]/.test(value)
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    return new Date(value).toISOString() === value
  } catch {
    return false
  }
}

function isHash(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
}

function cloneIntent(intent: WrongQuestionLifecycleCoordinationIntent): WrongQuestionLifecycleCoordinationIntent {
  if (intent.kind === 'occurrence') {
    return {
      kind: 'occurrence',
      learnerRef: intent.learnerRef,
      questionRef: intent.questionRef,
      source: { type: intent.source.type, ref: intent.source.ref },
      idempotencyKey: intent.idempotencyKey,
      occurredAt: intent.occurredAt,
    }
  }
  return {
    kind: 'correction',
    learnerRef: intent.learnerRef,
    questionRef: intent.questionRef,
    source: { type: 'wrong_question', ref: intent.source.ref },
    correct: intent.correct,
    idempotencyKey: intent.idempotencyKey,
    occurredAt: intent.occurredAt,
  }
}

function cloneReceipt(receipt: WrongQuestionLifecycleCoordinationReceipt): WrongQuestionLifecycleCoordinationReceipt {
  const base = {
    intent: cloneIntent(receipt.intent),
    businessFingerprint: receipt.businessFingerprint,
    phase: receipt.phase,
  }
  return receipt.phase === 'prepare'
    ? base
    : {
      intent: base.intent,
      businessFingerprint: base.businessFingerprint,
      phase: base.phase,
      wrongQuestionRef: receipt.wrongQuestionRef,
    }
}

function hasExactKeys(value: object, expected: readonly string[]): boolean {
  const keys = Object.keys(value)
  return keys.length === expected.length
    && expected.every(key => Object.prototype.hasOwnProperty.call(value, key))
}

function invalidCommand(): never {
  throw new LearningCoreError('invalid_command', '错题生命周期协调输入无效')
}

function invalidState(): never {
  throw new LearningCoreError('invalid_state', '错题生命周期协调收据状态无效')
}
