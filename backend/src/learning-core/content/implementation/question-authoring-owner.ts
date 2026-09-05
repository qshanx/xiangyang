import { LearningCoreError } from '../../public/v1/errors'
import type { QuestionReviewOwner } from './question-review-owner'
import type { QuestionAuthoringScopeGuard, QuestionContentAuthoringScopeCommand, QuestionPlacementScopeCommand } from './question-authoring-scope'
import { validateContentScope, validatePlacementScope } from './question-authoring-scope'
import { isWrittenResponseContent } from './written-response-content'
import { parseQuestionBankMarkdown, type MarkdownImportedQuestion } from './question-bank-markdown'
import { createHash } from 'node:crypto'

/** Restricted management capability. It is intentionally not part of content/public/v1. */
export const QUESTION_AUTHORING_OWNER = Symbol('QUESTION_AUTHORING_OWNER')

export type QuestionDraftInput = {
  type: 'choice' | 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank' | 'written_response'
  title: string
  content: Record<string, unknown>
  analysis?: string
  correctAnswer: string
  difficulty: 1 | 2 | 3
  sourceLabel?: string
}

export type CreateQuestionDraftCommand = QuestionContentAuthoringScopeCommand & {
  draft: QuestionDraftInput
  context: {
    idempotencyKey: string
    requestId: string
    correlationId: string
    occurredAt: string
  }
}

export type CreatedQuestionDraft = {
  bankRef: string
  questionRef: string
  authoringState: 'draft'
  contentVersion: 1
  placementVersion: 0
}

export type ReviseQuestionDraftCommand = QuestionContentAuthoringScopeCommand & {
  questionRef: string
  expectedContentVersion: number
  draft: QuestionDraftInput
  context: {
    idempotencyKey: string
    requestId: string
    correlationId: string
    occurredAt: string
  }
}

export type RevisedQuestionDraft = {
  questionRef: string
  authoringState: 'draft'
  contentVersion: number
  placementVersion: 0
}

export type PublishQuestionDraftCommand = QuestionContentAuthoringScopeCommand & {
  questionRef: string
  expectedContentVersion: number
  context: {
    idempotencyKey: string
    requestId: string
    correlationId: string
    occurredAt: string
  }
}

export type PublishedQuestionDraft = {
  questionRef: string
  authoringState: 'published_unbound'
  contentVersion: number
  reviewVersion: number
  contentHash: string
}

export type BindPublishedQuestionCommand = QuestionPlacementScopeCommand & {
  questionRef: string
  expectedPlacementVersion: number
  context: {
    idempotencyKey: string
    requestId: string
    correlationId: string
    occurredAt: string
  }
}

export type BoundPublishedQuestion = {
  questionRef: string
  authoringState: 'published_ready'
  contentVersion: number
  placementVersion: number
}

export type ImportQuestionBankMarkdownCommand = QuestionPlacementScopeCommand & {
  markdown: string
  sourceLabel: string
  test: { title: string; kind: 'unit_test' | 'midterm' | 'final' | 'custom' }
  context: { idempotencyKey: string; requestId: string; correlationId: string; occurredAt: string }
}

export type ImportedQuestionBank = { imported: number; replayed: number; importBatchRef: string; questionSetRef: string; questionSetVersion: number }

export type CopyQuestionAsDraftCommand = QuestionContentAuthoringScopeCommand & {
  questionRef: string
  context: {
    idempotencyKey: string
    requestId: string
    correlationId: string
    occurredAt: string
  }
}

export type RetirePublishedQuestionCommand = QuestionContentAuthoringScopeCommand & {
  questionRef: string
  expectedContentVersion: number
  reason: string
  context: {
    idempotencyKey: string
    requestId: string
    correlationId: string
    occurredAt: string
  }
}

export type RetiredPublishedQuestion = {
  questionRef: string
  authoringState: 'retired'
  contentVersion: number
  placementVersion: number
}

/** Safe list projection for the teacher workspace. It intentionally excludes answers, analysis, content JSON, hashes, and audit data. */
export type QuestionAuthoringListItem = {
  questionRef: string
  title: string
  type: string
  difficulty: 1 | 2 | 3
  origin: string
  sourceLabel?: string
  authoringState: 'draft' | 'published_unbound' | 'published_ready' | 'retired' | 'legacy_locked'
  contentVersion?: number
  placementVersion?: number
  isOwner: boolean
}

export type QuestionAuthoringListResult = {
  items: QuestionAuthoringListItem[]
  nextCursor?: string
}

/** Restricted detail projection for an already-authorized teacher workspace. */
export type QuestionAuthoringDetail = {
  questionRef: string
  title: string
  type: string
  difficulty: 1 | 2 | 3
  origin: string
  sourceLabel?: string
  authoringState: 'draft' | 'published_unbound' | 'published_ready' | 'retired' | 'legacy_locked'
  contentVersion?: number
  placementVersion?: number
  isOwner: boolean
  options: Array<{ label: string; content: string; isCorrect: boolean }>
  correctAnswer: string
  analysis?: string
}

/** Private persistence dependency for the one authoring state machine. */
export interface QuestionAuthoringDraftStore {
  createDraft(input: { command: CreateQuestionDraftCommand; draft: QuestionDraftInput }): Promise<CreatedQuestionDraft>
  reviseDraft(input: { command: ReviseQuestionDraftCommand; draft: QuestionDraftInput }): Promise<RevisedQuestionDraft>
  publishDraft(input: { command: PublishQuestionDraftCommand }): Promise<PublishedQuestionDraft>
  bindPublished(input: { command: BindPublishedQuestionCommand }): Promise<BoundPublishedQuestion>
  copyAsDraft(input: { command: CopyQuestionAsDraftCommand }): Promise<CreatedQuestionDraft>
  retirePublished(input: { command: RetirePublishedQuestionCommand }): Promise<RetiredPublishedQuestion>
  importMarkdown(input: { command: ImportQuestionBankMarkdownCommand; questions: MarkdownImportedQuestion[]; sourceHash: string }): Promise<ImportedQuestionBank>
  listQuestions(input: { command: QuestionContentAuthoringScopeCommand; state?: 'draft' | 'published' | 'retired'; cursor?: string; limit: number }): Promise<QuestionAuthoringListResult>
  readQuestion(input: { command: QuestionContentAuthoringScopeCommand; questionRef: string }): Promise<QuestionAuthoringDetail>
}

/**
 * The sole future authoring owner composes legacy admin review with the new
 * teacher capability fence. No state is advanced until the scope guard passes.
 */
export class QuestionAuthoringOwner implements QuestionReviewOwner {
  constructor(
    private readonly reviews: QuestionReviewOwner,
    private readonly scopes: QuestionAuthoringScopeGuard,
    private readonly drafts: QuestionAuthoringDraftStore,
  ) {}

  review(command: Parameters<QuestionReviewOwner['review']>[0]) { return this.reviews.review(command) }

  async authorizeContentPublish(command: QuestionContentAuthoringScopeCommand) {
    validateContentScope(command)
    const scope = await this.scopes.authorizeContentScope(command)
    if (scope.teacherRef !== command.actor.actorId || scope.classRef !== command.classRef || scope.bindingRef !== command.bindingRef
      || scope.courseRef !== command.courseRef) {
      throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化')
    }
    return scope
  }

  async createDraft(command: CreateQuestionDraftCommand): Promise<CreatedQuestionDraft> {
    validateCreateDraft(command)
    const draft = validateDraft(command.draft)
    return this.drafts.createDraft({ command: {
      actor: command.actor,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
      permission: 'question:create',
      context: command.context,
      draft,
    }, draft })
  }

  async reviseDraft(command: ReviseQuestionDraftCommand): Promise<RevisedQuestionDraft> {
    validateReviseDraft(command)
    const draft = validateDraft(command.draft)
    return this.drafts.reviseDraft({ command: {
      actor: command.actor,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
      permission: 'question:edit',
      questionRef: command.questionRef,
      expectedContentVersion: command.expectedContentVersion,
      context: command.context,
      draft,
    }, draft })
  }

  async listQuestions(command: QuestionContentAuthoringScopeCommand & { state?: 'draft' | 'published' | 'retired'; cursor?: string; limit?: number }): Promise<QuestionAuthoringListResult> {
    validateContentScope(command)
    if (command.state !== undefined && !['draft', 'published', 'retired'].includes(command.state)
      || command.cursor !== undefined && !validCursor(command.cursor)
      || command.limit !== undefined && (!Number.isSafeInteger(command.limit) || command.limit < 1 || command.limit > 100)) invalid()
    return this.drafts.listQuestions({
      command: { actor: command.actor, classRef: command.classRef, bindingRef: command.bindingRef, courseRef: command.courseRef },
      ...(command.state === undefined ? {} : { state: command.state }),
      ...(command.cursor === undefined ? {} : { cursor: command.cursor }),
      limit: command.limit ?? 20,
    })
  }

  async readQuestion(command: QuestionContentAuthoringScopeCommand & { questionRef: string }): Promise<QuestionAuthoringDetail> {
    validateContentScope(command)
    if (!/^question:[1-9]\d*$/.test(command.questionRef)) invalid()
    return this.drafts.readQuestion({
      command: { actor: command.actor, classRef: command.classRef, bindingRef: command.bindingRef, courseRef: command.courseRef },
      questionRef: command.questionRef,
    })
  }

  /** The private writer owns its transaction-scoped immutable publish receipt. */
  async publishDraft(command: PublishQuestionDraftCommand): Promise<PublishedQuestionDraft> {
    validatePublishDraft(command)
    return this.drafts.publishDraft({ command: {
      actor: command.actor,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
      questionRef: command.questionRef,
      expectedContentVersion: command.expectedContentVersion,
      context: {
        idempotencyKey: command.context.idempotencyKey,
        requestId: command.context.requestId,
        correlationId: command.context.correlationId,
        occurredAt: command.context.occurredAt,
      },
    } })
  }

  async bindPublished(command: BindPublishedQuestionCommand): Promise<BoundPublishedQuestion> {
    validateBindPublished(command)
    return this.drafts.bindPublished({ command: {
      actor: command.actor,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
      lessonRef: command.lessonRef,
      primaryKnowledgePointRef: command.primaryKnowledgePointRef,
      permission: 'question:edit',
      questionRef: command.questionRef,
      expectedPlacementVersion: command.expectedPlacementVersion,
      context: command.context,
    } })
  }

  async importMarkdown(command: ImportQuestionBankMarkdownCommand): Promise<ImportedQuestionBank> {
    validatePlacementScope(command)
    validateContext(command.context)
    if (!bounded(command.sourceLabel, 200)) invalid()
    if (!command.test || typeof command.test !== 'object' || !bounded(command.test.title, 200)
      || !['unit_test', 'midterm', 'final', 'custom'].includes(command.test.kind)) invalid()
    const questions = parseQuestionBankMarkdown(command.markdown)
    if (questions.length !== 5) throw new LearningCoreError('invalid_command', '命名测试首期必须恰好包含 5 道题')
    return this.drafts.importMarkdown({ command: { ...command, test: { title: command.test.title.trim(), kind: command.test.kind }, permission: 'question:create' }, questions, sourceHash: sourceHash(command.markdown) })
  }

  async copyAsDraft(command: CopyQuestionAsDraftCommand): Promise<CreatedQuestionDraft> {
    validateCopyAsDraft(command)
    return this.drafts.copyAsDraft({ command: {
      actor: command.actor,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
      permission: 'question:create',
      questionRef: command.questionRef,
      context: command.context,
    } })
  }

  async retirePublished(command: RetirePublishedQuestionCommand): Promise<RetiredPublishedQuestion> {
    validateRetirePublished(command)
    return this.drafts.retirePublished({ command: {
      actor: command.actor,
      classRef: command.classRef,
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
      permission: 'question:edit',
      questionRef: command.questionRef,
      expectedContentVersion: command.expectedContentVersion,
      reason: command.reason.trim(),
      context: command.context,
    } })
  }

  async authorizePlacement(command: QuestionPlacementScopeCommand) { validatePlacementScope(command); const scope = await this.scopes.authorizePlacementScope(command); if (scope.teacherRef !== command.actor.actorId || scope.classRef !== command.classRef || scope.bindingRef !== command.bindingRef || scope.courseRef !== command.courseRef || scope.lessonRef !== command.lessonRef || scope.primaryKnowledgePointRef !== command.primaryKnowledgePointRef) throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化'); return scope }
}

function validateDraft(value: unknown): QuestionDraftInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
  const draft = value as Record<string, unknown>
  const allowed = ['type', 'title', 'content', 'analysis', 'correctAnswer', 'difficulty', 'sourceLabel']
  if (Object.keys(draft).some(key => !allowed.includes(key))
    || !['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'written_response'].includes(String(draft.type))
    || !bounded(draft.title, 20_000)
    || !plainObject(draft.content)
    || (draft.type === 'written_response' && !isWrittenResponseContent(draft.content))
    || (draft.analysis !== undefined && !bounded(draft.analysis, 20_000))
    || !bounded(draft.correctAnswer, 20_000)
    || ![1, 2, 3].includes(draft.difficulty as number)
    || (draft.sourceLabel !== undefined && !bounded(draft.sourceLabel, 200))) invalid()
  return {
    type: draft.type as QuestionDraftInput['type'],
    title: draft.title as string,
    content: cloneJson(draft.content as Record<string, unknown>),
    ...(draft.analysis === undefined ? {} : { analysis: draft.analysis as string }),
    correctAnswer: draft.correctAnswer as string,
    difficulty: draft.difficulty as QuestionDraftInput['difficulty'],
    ...(draft.sourceLabel === undefined ? {} : { sourceLabel: draft.sourceLabel as string }),
  }
}

function plainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
}

function cloneJson(value: Record<string, unknown>): Record<string, unknown> {
  try {
    const cloned = JSON.parse(JSON.stringify(value))
    if (!plainObject(cloned)) invalid()
    return cloned
  } catch {
    invalid()
  }
}

function bounded(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
function validCursor(value: string) {
  const match = /^q1:([1-9]\d*)$/.exec(value)
  return match !== null && Number.isSafeInteger(Number(match[1]))
}
function sourceHash(value: string) { return createHash('sha256').update(value).digest('hex') }
function validateCreateDraft(command: CreateQuestionDraftCommand) {
  validateContentScope(command)
  validateContext(command.context)
}
function validatePublishDraft(command: PublishQuestionDraftCommand) {
  validateContentScope(command)
  if (!/^question:[1-9]\d*$/.test(command.questionRef) || !Number.isSafeInteger(command.expectedContentVersion) || command.expectedContentVersion < 1
    ) invalid()
  validateContext(command.context)
}
function validateReviseDraft(command: ReviseQuestionDraftCommand) {
  validateContentScope(command)
  if (!/^question:[1-9]\d*$/.test(command.questionRef) || !Number.isSafeInteger(command.expectedContentVersion) || command.expectedContentVersion < 1) invalid()
  validateContext(command.context)
}
function validateBindPublished(command: BindPublishedQuestionCommand) {
  validatePlacementScope(command)
  if (!/^question:[1-9]\d*$/.test(command.questionRef) || !Number.isSafeInteger(command.expectedPlacementVersion) || command.expectedPlacementVersion < 0) invalid()
  validateContext(command.context)
}
function validateCopyAsDraft(command: CopyQuestionAsDraftCommand) {
  validateContentScope(command)
  if (!/^question:[1-9]\d*$/.test(command.questionRef)) invalid()
  validateContext(command.context)
}
function validateRetirePublished(command: RetirePublishedQuestionCommand) {
  validateContentScope(command)
  if (!/^question:[1-9]\d*$/.test(command.questionRef) || !Number.isSafeInteger(command.expectedContentVersion) || command.expectedContentVersion < 1 || !bounded(command.reason, 500)) invalid()
  validateContext(command.context)
}
function validateContext(context: unknown) {
  const value = context as Record<string, unknown> | null
  if (!value || !bounded(value.idempotencyKey, 160) || !bounded(value.requestId, 160)
    || !bounded(value.correlationId, 160) || typeof value.occurredAt !== 'string'
    || !Number.isFinite(Date.parse(value.occurredAt)) || new Date(value.occurredAt).toISOString() !== value.occurredAt) invalid()
}
function invalid(): never { throw new LearningCoreError('invalid_command', '题目草稿内容无效') }
