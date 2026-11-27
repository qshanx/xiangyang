import { PRIVATE_COACH_CARD_ORIGIN } from '../../correction/public/v1/coach-card-wrong-question-owner.interface'
import { LearningCoreError } from '../../public/v1/errors'
import { createHash, randomUUID } from 'node:crypto'
import type { BindPublishedQuestionCommand, BoundPublishedQuestion, CopyQuestionAsDraftCommand, CreateQuestionDraftCommand, CreatedQuestionDraft, ImportQuestionBankMarkdownCommand, ImportedQuestionBank, PublishedQuestionDraft, PublishQuestionDraftCommand, QuestionAuthoringDetail, QuestionAuthoringDraftStore, QuestionAuthoringListItem, QuestionAuthoringListResult, QuestionDraftInput, RetiredPublishedQuestion, RetirePublishedQuestionCommand, RevisedQuestionDraft, ReviseQuestionDraftCommand } from '../implementation/question-authoring-owner'
import type { MarkdownImportedQuestion } from '../implementation/question-bank-markdown'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { QuestionContentAuthoringScopeCommand } from '../implementation/question-authoring-scope'
import { PrismaQuestionAuthoringScopeGuard } from './prisma-question-authoring-scope-guard'
import { canonicalReviewedQuestionContentHash, isCompleteReviewedQuestionContent } from '../implementation/reviewed-question-content'
import { decodeQuestionAuthoringRow } from '../implementation/question-authoring-row'

type QuestionAuthoringPrisma = {
  $transaction<T>(work: (tx: QuestionAuthoringPrisma) => Promise<T>): Promise<T>
  questionBank: {
    findUnique(args: unknown): Promise<{ id: number; courseId?: number | null } | null>
    create(args: unknown): Promise<{ id: number }>
    update(args: unknown): Promise<unknown>
  }
  question: {
    create(args: unknown): Promise<{ id: number }>
    findUnique(args: unknown): Promise<DraftQuestionRow | null>
    findFirst(args: unknown): Promise<DraftQuestionRow | null>
    findMany(args: unknown): Promise<DraftQuestionRow[]>
    updateMany(args: unknown): Promise<{ count: number }>
  }
  questionKnowledgePoint: { create(args: unknown): Promise<unknown> }
  questionOption: { createMany(args: unknown): Promise<unknown> }
  questionReviewEvent: {
    findUnique(args: unknown): Promise<QuestionPublishReceipt | null>
    create(args: unknown): Promise<unknown>
  }
  questionAuthoringDraftReceipt: {
    findUnique(args: unknown): Promise<QuestionDraftReceipt | null>
    create(args: unknown): Promise<unknown>
    update(args: unknown): Promise<unknown>
  }
  questionImportBatch: {
    findUnique(args: unknown): Promise<ImportBatchRow | null>
    create(args: unknown): Promise<ImportBatchRow>
  }
  questionImportBatchItem: { create(args: unknown): Promise<unknown> }
  questionSet: { create(args: unknown): Promise<QuestionSetRow> }
  questionSetVersion: { create(args: unknown): Promise<QuestionSetVersionRow>; findFirst(args: unknown): Promise<QuestionSetVersionRow | null> }
  questionSetVersionItem: { create(args: unknown): Promise<unknown> }
  auditLog: { create(args: unknown): Promise<unknown> }
  $queryRawUnsafe?(query: string, ...values: unknown[]): Promise<unknown>
}

type DraftQuestionRow = {
  id: number
  questionBankId: number
  createdById: number
  type: string
  title: string
  correctAnswer: string
  analysis: string | null
  difficulty: number
  content: Record<string, unknown>
  chapterId: number | null
  knowledgePointId: number | null
  origin: string
  sourceLabel: string | null
  reviewStatus: string
  reviewVersion: number
  contentHash: string | null
  authoringState: string | null
  contentVersion: number | null
  placementVersion: number | null
  status: number
  options: Array<{ label: string; content: string; isCorrect: number; sortOrder: number }>
  knowledgePoints: Array<{ knowledgePointId: number }>
}

type QuestionPublishReceipt = {
  questionId: number
  toStatus: string
  contentHash: string
  reviewVersion: number
  commandHash: string
}

type QuestionDraftReceipt = {
  questionId: number | null
  commandHash: string
  question: { questionBankId: number; createdById: number; origin: string } | null
}

type ImportBatchRow = { id: number; batchRef: string }
type QuestionSetRow = { id: number; setRef: string }
type QuestionSetVersionRow = { id: number; version: number; questionSet: { setRef: string } }

/** Prisma write adapter for QuestionAuthoring's single draft creation path. */
export class PrismaQuestionAuthoringDraftStore implements QuestionAuthoringDraftStore {
  constructor(private readonly prisma: Pick<QuestionAuthoringPrisma, '$transaction' | 'questionBank' | 'question'>, private readonly scopes: PrismaQuestionAuthoringScopeGuard) {}

  async createDraft(input: { command: CreateQuestionDraftCommand; draft: QuestionDraftInput }): Promise<CreatedQuestionDraft> {
    try {
      return await this.prisma.$transaction(tx => this.createInTransaction(tx, input))
    } catch (error) {
      if (!uniqueConflict(error)) throw dependency(error)
      try {
        return await this.prisma.$transaction(tx => this.createInTransaction(tx, input))
      } catch (retryError) {
        throw dependency(retryError)
      }
    }
  }

  async reviseDraft(input: { command: ReviseQuestionDraftCommand; draft: QuestionDraftInput }): Promise<RevisedQuestionDraft> {
    try {
      return await this.prisma.$transaction(tx => this.reviseInTransaction(tx, input))
    } catch (error) {
      if (!uniqueConflict(error)) throw dependency(error)
      try {
        return await this.prisma.$transaction(tx => this.reviseInTransaction(tx, input))
      } catch (retryError) {
        throw dependency(retryError)
      }
    }
  }

  async publishDraft(input: { command: PublishQuestionDraftCommand }): Promise<PublishedQuestionDraft> {
    try {
      return await this.prisma.$transaction(tx => this.publishInTransaction(tx, input.command))
    } catch (error) {
      throw dependency(error, '教师题目发布暂不可用')
    }
  }

  async bindPublished(input: { command: BindPublishedQuestionCommand }): Promise<BoundPublishedQuestion> {
    try {
      return await this.prisma.$transaction(tx => this.bindInTransaction(tx, input.command))
    } catch (error) {
      if (!uniqueConflict(error)) throw dependency(error, '教师题目关联课时暂不可用')
      try {
        return await this.prisma.$transaction(tx => this.bindInTransaction(tx, input.command))
      } catch (retryError) {
        throw dependency(retryError, '教师题目关联课时暂不可用')
      }
    }
  }

  async copyAsDraft(input: { command: CopyQuestionAsDraftCommand }): Promise<CreatedQuestionDraft> {
    try {
      return await this.prisma.$transaction(tx => this.copyInTransaction(tx, input.command))
    } catch (error) {
      if (!uniqueConflict(error)) throw dependency(error, '教师题目复制暂不可用')
      try {
        return await this.prisma.$transaction(tx => this.copyInTransaction(tx, input.command))
      } catch (retryError) {
        throw dependency(retryError, '教师题目复制暂不可用')
      }
    }
  }

  async retirePublished(input: { command: RetirePublishedQuestionCommand }): Promise<RetiredPublishedQuestion> {
    try {
      return await this.prisma.$transaction(tx => this.retireInTransaction(tx, input.command))
    } catch (error) {
      throw dependency(error, '教师题目停用暂不可用')
    }
  }

  async importMarkdown(input: { command: ImportQuestionBankMarkdownCommand; questions: MarkdownImportedQuestion[]; sourceHash: string }): Promise<ImportedQuestionBank> {
    try { return await this.prisma.$transaction(tx => this.importMarkdownInTransaction(tx, input)) }
    catch (error) {
      if (!uniqueConflict(error)) throw dependency(error, '题库 Markdown 导入暂不可用')
      try { return await this.prisma.$transaction(tx => this.importMarkdownInTransaction(tx, input)) }
      catch (retryError) { throw dependency(retryError, '题库 Markdown 导入暂不可用') }
    }
  }

  async listQuestions(input: { command: QuestionContentAuthoringScopeCommand; state?: 'draft' | 'published' | 'retired'; cursor?: string; limit: number }): Promise<QuestionAuthoringListResult> {
    try {
      const scope = await this.scopes.authorizeContentScope(input.command)
      const { teacherId, courseId } = idsForScope(scope, input.command)
      const bank = await this.prisma.questionBank.findUnique({ where: { courseId }, select: { id: true } })
      if (!bank) return { items: [] }
      const afterId = input.cursor === undefined ? undefined : cursorId(input.cursor)
      const questions = await this.prisma.question.findMany({
        where: {
          questionBankId: bank.id,
          origin: { not: PRIVATE_COACH_CARD_ORIGIN },
          ...(afterId === undefined ? {} : { id: { lt: afterId } }),
          ...(input.state === 'draft' ? { authoringState: 'draft' } : {}),
          ...(input.state === 'published' ? { authoringState: { in: ['published_unbound', 'published_ready'] } } : {}),
          ...(input.state === 'retired' ? { authoringState: 'retired' } : {}),
        },
        select: questionForListSelect,
        orderBy: { id: 'desc' },
        take: input.limit + 1,
      })
      const page = questions.slice(0, input.limit)
      return {
        items: page.map(question => this.toListItem(question, teacherId)),
        ...(questions.length > input.limit ? { nextCursor: `q1:${page[page.length - 1].id}` } : {}),
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师题目列表暂不可用')
    }
  }

  async readQuestion(input: { command: QuestionContentAuthoringScopeCommand; questionRef: string }): Promise<QuestionAuthoringDetail> {
    try {
      const scope = await this.scopes.authorizeContentScope(input.command)
      const { teacherId, courseId } = idsForScope(scope, input.command)
      const questionId = readCanonicalNumericLearningRef(input.questionRef, 'question')
      if (questionId === null) throw new LearningCoreError('invalid_command', '题目详情请求无效')
      const bank = await this.prisma.questionBank.findUnique({ where: { courseId }, select: { id: true } })
      if (!bank) throw new LearningCoreError('not_found', '题目不存在')
      const question = await this.prisma.question.findFirst({ where: { id: questionId, questionBankId: bank.id, origin: { not: PRIVATE_COACH_CARD_ORIGIN } }, select: questionForDetailSelect })
      if (!question) throw new LearningCoreError('not_found', '题目不存在')
      return this.toDetail(question, teacherId)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '教师题目详情暂不可用')
    }
  }

  private async createInTransaction(tx: QuestionAuthoringPrisma, input: { command: CreateQuestionDraftCommand; draft: QuestionDraftInput }) {
    const scope = await this.scopes.authorizeContentScopeInTransaction(tx, input.command)
    const { teacherId, courseId } = idsForScope(scope, input.command)
    const commandHash = this.createCommandHash(input.command)
    const replay = await this.readDraftReceipt(tx, scope.teacherRef, input.command, commandHash, courseId, teacherId)
    if (replay) return replay
    await tx.questionAuthoringDraftReceipt.create({ data: {
      teacherRef: scope.teacherRef,
      idempotencyKey: input.command.context.idempotencyKey,
      commandHash,
    } })
    const existing = await tx.questionBank.findUnique({ where: { courseId }, select: { id: true } })
    const bank = existing ?? await tx.questionBank.create({ data: {
      name: '课程题库',
      courseId,
      status: 1,
      createdById: teacherId,
    } })
    const created = await this.createQuestion(tx, bank.id, teacherId, input.draft)
    const questionId = readCanonicalNumericLearningRef(created.questionRef, 'question')
    if (questionId === null) throw new LearningCoreError('invalid_state', '题目草稿创建结果损坏')
    await tx.questionAuthoringDraftReceipt.update({
      where: { teacherRef_idempotencyKey: { teacherRef: scope.teacherRef, idempotencyKey: input.command.context.idempotencyKey } },
      data: { questionId },
    })
    return created
  }

  private async createQuestion(tx: QuestionAuthoringPrisma, questionBankId: number, teacherId: number, draft: QuestionDraftInput): Promise<CreatedQuestionDraft> {
    const question = await tx.question.create({ data: {
      questionBankId,
      type: draft.type,
      title: draft.title,
      content: draft.content,
      analysis: draft.analysis ?? null,
      correctAnswer: draft.correctAnswer,
      difficulty: draft.difficulty,
      status: 0,
      origin: 'manual',
      sourceLabel: draft.sourceLabel ?? null,
      reviewStatus: 'pending_review',
      authoringState: 'draft',
      contentVersion: 1,
      placementVersion: 0,
      chapterId: null,
      knowledgePointId: null,
      createdById: teacherId,
    } })
    return { bankRef: `question-bank:${questionBankId}`, questionRef: `question:${question.id}`, authoringState: 'draft', contentVersion: 1, placementVersion: 0 }
  }

  private async importMarkdownInTransaction(tx: QuestionAuthoringPrisma, input: { command: ImportQuestionBankMarkdownCommand; questions: MarkdownImportedQuestion[]; sourceHash: string }): Promise<ImportedQuestionBank> {
    const scope = await this.scopes.authorizePlacementScopeInTransaction(tx, input.command)
    const { teacherId, courseId } = idsForScope(scope, input.command)
    const lessonId = readCanonicalNumericLearningRef(scope.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(scope.primaryKnowledgePointRef, 'knowledge-point')
    if (lessonId === null || knowledgePointId === null) throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化')
    const existing = await tx.questionBank.findUnique({ where: { courseId }, select: { id: true } })
    const bank = existing ?? await tx.questionBank.create({ data: { name: '课程题库', courseId, status: 1, createdById: teacherId } })
    const priorBatch = await tx.questionImportBatch.findUnique({
      where: { questionBankId_courseId_lessonId_primaryKnowledgePointId_sourceDigest: {
        questionBankId: bank.id, courseId, lessonId, primaryKnowledgePointId: knowledgePointId, sourceDigest: input.sourceHash,
      } },
      select: { id: true, batchRef: true },
    })
    if (priorBatch) {
      const priorVersion = await tx.questionSetVersion.findFirst({
        where: { importBatchId: priorBatch.id, status: 'published' },
        select: { id: true, version: true, questionSet: { select: { setRef: true } } },
      })
      if (!priorVersion) throw new LearningCoreError('invalid_state', '题库导入批次缺少已发布测试版本')
      return { imported: 0, replayed: input.questions.length, importBatchRef: priorBatch.batchRef, questionSetRef: priorVersion.questionSet.setRef, questionSetVersion: priorVersion.version }
    }
    const now = new Date()
    const batch = await tx.questionImportBatch.create({ data: {
      batchRef: `question-import-batch:${randomUUID()}`,
      questionBankId: bank.id, courseId, lessonId, primaryKnowledgePointId: knowledgePointId,
      title: input.command.test.title, kind: input.command.test.kind, sourceKind: 'teacher_markdown', sourceDigest: input.sourceHash,
      classificationStatus: 'confirmed', createdById: teacherId, confirmedById: teacherId, confirmedAt: now,
    }, select: { id: true, batchRef: true } })
    const questionSet = await tx.questionSet.create({ data: {
      setRef: `question-set:${randomUUID()}`, questionBankId: bank.id, courseId, title: input.command.test.title,
      kind: input.command.test.kind, status: 'published', createdById: teacherId,
    }, select: { id: true, setRef: true } })
    const questionSetVersion = await tx.questionSetVersion.create({ data: {
      questionSetId: questionSet.id, version: 1, lessonId, primaryKnowledgePointId: knowledgePointId,
      importBatchId: batch.id, status: 'published', createdById: teacherId, publishedAt: now,
    }, select: { id: true, version: true, questionSet: { select: { setRef: true } } } })
    let imported = 0; let replayed = 0
    for (const item of input.questions) {
      const sourceRef = `teacher-markdown:course:${courseId}:lesson:${lessonId}:kp:${knowledgePointId}:${input.sourceHash}:question:${item.ordinal}`
      const found = await tx.question.findFirst({ where: { sourceRef }, select: { id: true, contentVersion: true, contentHash: true } })
      if (found) {
        if (!found.contentVersion || !found.contentHash) throw new LearningCoreError('invalid_state', '重复题目缺少可冻结的内容版本')
        await this.linkImportedQuestion(tx, { batchId: batch.id, questionSetVersionId: questionSetVersion.id, questionId: found.id, ordinal: item.ordinal, contentVersion: found.contentVersion, contentHash: found.contentHash })
        replayed += 1
        continue
      }
      const sourceLabel = input.command.sourceLabel
      const contentHash = canonicalReviewedQuestionContentHash({
        type: item.type, title: item.title, correctAnswer: item.correctAnswer, analysis: item.analysis, difficulty: item.difficulty,
        chapterId: lessonId, knowledgePointId, origin: 'teacher_markdown_import', sourceLabel, options: item.options,
      })
      const created = await tx.question.create({ data: {
        questionBankId: bank.id, type: item.type, title: item.title, content: { format: 'xiangyang-question-bank/v1' }, analysis: item.analysis,
        correctAnswer: item.correctAnswer, difficulty: item.difficulty, status: 1, origin: 'teacher_markdown_import', sourceRef, sourceLabel,
        reviewStatus: 'approved', reviewedById: teacherId, reviewedAt: new Date(), reviewVersion: 1, contentHash, authoringState: 'published_ready',
        contentVersion: 1, placementVersion: 1, chapterId: lessonId, knowledgePointId, createdById: teacherId,
      } })
      if (item.options.length) await tx.questionOption.createMany({ data: item.options.map((option, index) => ({ questionId: created.id, label: option.label, content: option.content, isCorrect: option.isCorrect, sortOrder: index + 1 })) })
      await tx.questionKnowledgePoint.create({ data: { questionId: created.id, knowledgePointId } })
      await tx.questionReviewEvent.create({ data: { questionId: created.id, fromStatus: 'pending_review', toStatus: 'approved', contentHash, reviewVersion: 1, adminId: teacherId, adminRef: scope.teacherRef, reason: '教师本地题库整理后上传', idempotencyKey: `markdown:${input.sourceHash.slice(0, 40)}:${item.ordinal}`, commandHash: contentHash } })
      await tx.auditLog.create({ data: { userId: teacherId, auditType: 'question_authoring', targetType: 'question', targetId: created.id, action: 'import_markdown_question', beforeValue: null, afterValue: { authoringState: 'published_ready', sourceRef }, isSuspicious: 0 } })
      await this.linkImportedQuestion(tx, { batchId: batch.id, questionSetVersionId: questionSetVersion.id, questionId: created.id, ordinal: item.ordinal, contentVersion: 1, contentHash })
      imported += 1
    }
    if (imported) {
      const total = await tx.question.findMany({ where: { questionBankId: bank.id }, select: { id: true } })
      await tx.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: total.length } })
    }
    return { imported, replayed, importBatchRef: batch.batchRef, questionSetRef: questionSet.setRef, questionSetVersion: questionSetVersion.version }
  }

  private async linkImportedQuestion(tx: QuestionAuthoringPrisma, input: { batchId: number; questionSetVersionId: number; questionId: number; ordinal: number; contentVersion: number; contentHash: string }) {
    const snapshot = { questionContentVersion: input.contentVersion, questionContentHash: input.contentHash }
    await tx.questionImportBatchItem.create({ data: { importBatchId: input.batchId, questionId: input.questionId, ordinal: input.ordinal, ...snapshot } })
    await tx.questionSetVersionItem.create({ data: { questionSetVersionId: input.questionSetVersionId, questionId: input.questionId, ordinal: input.ordinal, ...snapshot } })
  }

  private async reviseInTransaction(tx: QuestionAuthoringPrisma, input: { command: ReviseQuestionDraftCommand; draft: QuestionDraftInput }): Promise<RevisedQuestionDraft> {
    const scope = await this.scopes.authorizeContentScopeInTransaction(tx, input.command)
    const { teacherId, courseId } = idsForScope(scope, input.command)
    const questionId = readCanonicalNumericLearningRef(input.command.questionRef, 'question')
    if (questionId === null) throw new LearningCoreError('invalid_command', '题目草稿修改请求无效')
    const commandHash = this.reviseCommandHash(input.command)
    const replay = await this.readReviseDraftReceipt(tx, scope.teacherRef, input.command, questionId, commandHash, courseId, teacherId)
    if (replay) return replay

    const pointer = await tx.question.findUnique({ where: { id: questionId }, select: { id: true, questionBankId: true } })
    if (!pointer) throw new LearningCoreError('not_found', '题目不存在')
    const bank = await tx.questionBank.findUnique({ where: { id: pointer.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('not_found', '题目不存在')

    const current = await tx.question.findUnique({ where: { id: questionId }, select: questionForPublishSelect })
    if (!current || current.questionBankId !== bank.id || current.createdById !== teacherId || current.origin !== 'manual') {
      throw new LearningCoreError('not_found', '题目不存在')
    }
    if (current.authoringState !== 'draft' || current.reviewStatus !== 'pending_review' || current.contentVersion !== input.command.expectedContentVersion
      || current.placementVersion !== 0 || current.status !== 0 || current.chapterId !== null || current.knowledgePointId !== null
      || current.knowledgePoints.length !== 0) {
      throw new LearningCoreError('invalid_state', '题目草稿状态已变化')
    }

    await tx.questionAuthoringDraftReceipt.create({ data: {
      teacherRef: scope.teacherRef,
      idempotencyKey: input.command.context.idempotencyKey,
      commandHash,
      questionId,
    } })
    const updated = await tx.question.updateMany({ where: {
      id: questionId,
      questionBankId: bank.id,
      createdById: teacherId,
      origin: 'manual',
      authoringState: 'draft',
      contentVersion: input.command.expectedContentVersion,
      placementVersion: 0,
      status: 0,
      reviewStatus: 'pending_review',
      reviewVersion: current.reviewVersion,
    }, data: {
      type: input.draft.type,
      title: input.draft.title,
      content: input.draft.content,
      analysis: input.draft.analysis ?? null,
      correctAnswer: input.draft.correctAnswer,
      difficulty: input.draft.difficulty,
      sourceLabel: input.draft.sourceLabel ?? null,
      contentVersion: { increment: 1 },
    } })
    if (updated.count !== 1) throw new LearningCoreError('invalid_state', '题目草稿状态已变化')
    return {
      questionRef: input.command.questionRef,
      authoringState: 'draft',
      contentVersion: input.command.expectedContentVersion + 1,
      placementVersion: 0,
    }
  }

  private async publishInTransaction(tx: QuestionAuthoringPrisma, command: PublishQuestionDraftCommand): Promise<PublishedQuestionDraft> {
    const scope = await this.scopes.authorizeContentScopeInTransaction(tx, command)
    const { teacherId, courseId } = idsForScope(scope, command)
    const questionId = readCanonicalNumericLearningRef(command.questionRef, 'question')
    if (questionId === null) throw new LearningCoreError('invalid_command', '题目发布请求无效')
    const commandHash = this.publishCommandHash(command)
    const replay = await this.readPublishReceipt(tx, scope.teacherRef, command, questionId, commandHash)
    if (replay) return replay

    const pointer = await tx.question.findUnique({ where: { id: questionId }, select: { id: true, questionBankId: true } })
    if (!pointer) throw new LearningCoreError('not_found', '题目不存在')
    const bank = await tx.questionBank.findUnique({ where: { id: pointer.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('not_found', '题目不存在')
    await this.lockBankAndQuestion(tx, bank.id, questionId)
    const lockedReplay = await this.readPublishReceipt(tx, scope.teacherRef, command, questionId, commandHash)
    if (lockedReplay) return lockedReplay

    const current = await tx.question.findUnique({ where: { id: questionId }, select: questionForPublishSelect })
    if (!current || current.questionBankId !== bank.id || current.createdById !== teacherId || current.origin !== 'manual') throw new LearningCoreError('not_found', '题目不存在')
    if (current.authoringState !== 'draft' || current.reviewStatus !== 'pending_review' || current.contentVersion !== command.expectedContentVersion || current.placementVersion !== 0 || current.status !== 0) {
      throw new LearningCoreError('invalid_state', '题目草稿状态已变化')
    }
    if (current.chapterId !== null || current.knowledgePointId !== null || current.knowledgePoints.length !== 0) {
      throw new LearningCoreError('invalid_state', '题目草稿绑定状态损坏')
    }
    if (!isCompleteReviewedQuestionContent(current)) throw new LearningCoreError('invalid_state', '题目不完整，无法发布')
    const contentHash = canonicalReviewedQuestionContentHash(current)
    const reviewVersion = current.reviewVersion + 1
    const updated = await tx.question.updateMany({ where: {
      id: questionId,
      questionBankId: bank.id,
      createdById: teacherId,
      origin: 'manual',
      authoringState: 'draft',
      contentVersion: command.expectedContentVersion,
      placementVersion: 0,
      status: 0,
      reviewStatus: 'pending_review',
      reviewVersion: current.reviewVersion,
    }, data: {
      reviewStatus: 'approved',
      status: 1,
      reviewedById: teacherId,
      reviewedAt: new Date(),
      reviewVersion: { increment: 1 },
      contentHash,
      authoringState: 'published_unbound',
    } })
    if (updated.count !== 1) throw new LearningCoreError('invalid_state', '题目草稿状态已变化')
    await tx.questionReviewEvent.create({ data: {
      questionId,
      fromStatus: current.reviewStatus,
      toStatus: 'approved',
      contentHash,
      reviewVersion,
      adminId: teacherId,
      adminRef: scope.teacherRef,
      reason: null,
      // Legacy column names remain schema debt; this is the teacher's immutable publish receipt.
      idempotencyKey: command.context.idempotencyKey,
      commandHash,
    } })
    await tx.auditLog.create({ data: {
      userId: teacherId,
      auditType: 'question_authoring',
      targetType: 'question',
      targetId: questionId,
      action: 'publish_content',
      beforeValue: { authoringState: 'draft', contentVersion: current.contentVersion, reviewVersion: current.reviewVersion, reviewStatus: current.reviewStatus },
      afterValue: { authoringState: 'published_unbound', contentVersion: current.contentVersion, reviewVersion, reviewStatus: 'approved' },
      isSuspicious: 0,
    } })
    return { questionRef: command.questionRef, authoringState: 'published_unbound', contentVersion: command.expectedContentVersion, reviewVersion, contentHash }
  }

  private async bindInTransaction(tx: QuestionAuthoringPrisma, command: BindPublishedQuestionCommand): Promise<BoundPublishedQuestion> {
    const scope = await this.scopes.authorizePlacementScopeInTransaction(tx, command)
    const { teacherId, courseId } = idsForScope(scope, command)
    const questionId = readCanonicalNumericLearningRef(command.questionRef, 'question')
    const lessonId = readCanonicalNumericLearningRef(command.lessonRef, 'lesson')
    const knowledgePointId = readCanonicalNumericLearningRef(command.primaryKnowledgePointRef, 'knowledge-point')
    if (questionId === null || lessonId === null || knowledgePointId === null) throw new LearningCoreError('invalid_command', '题目关联课时请求无效')
    const commandHash = this.bindCommandHash(command)
    const replay = await this.readBindReceipt(tx, scope.teacherRef, command, questionId, commandHash, courseId, teacherId)
    if (replay) return replay

    const pointer = await tx.question.findUnique({ where: { id: questionId }, select: { id: true, questionBankId: true } })
    if (!pointer) throw new LearningCoreError('not_found', '题目不存在')
    const bank = await tx.questionBank.findUnique({ where: { id: pointer.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('not_found', '题目不存在')
    await this.lockBankAndQuestion(tx, bank.id, questionId)
    const lockedReplay = await this.readBindReceipt(tx, scope.teacherRef, command, questionId, commandHash, courseId, teacherId)
    if (lockedReplay) return lockedReplay

    const current = await tx.question.findUnique({ where: { id: questionId }, select: questionForPublishSelect })
    if (!current || current.questionBankId !== bank.id || current.createdById !== teacherId || current.origin !== 'manual') throw new LearningCoreError('not_found', '题目不存在')
    if (current.authoringState !== 'published_unbound' || current.reviewStatus !== 'approved' || current.status !== 1
      || current.placementVersion !== command.expectedPlacementVersion || current.chapterId !== null || current.knowledgePointId !== null
      || current.knowledgePoints.length !== 0) throw new LearningCoreError('invalid_state', '题目关联状态已变化')

    await tx.questionAuthoringDraftReceipt.create({ data: {
      teacherRef: scope.teacherRef,
      idempotencyKey: command.context.idempotencyKey,
      commandHash,
      questionId,
    } })
    const updated = await tx.question.updateMany({ where: {
      id: questionId,
      questionBankId: bank.id,
      createdById: teacherId,
      origin: 'manual',
      authoringState: 'published_unbound',
      placementVersion: command.expectedPlacementVersion,
      status: 1,
      reviewStatus: 'approved',
      reviewVersion: current.reviewVersion,
      chapterId: null,
      knowledgePointId: null,
    }, data: {
      chapterId: lessonId,
      knowledgePointId,
      contentHash: canonicalReviewedQuestionContentHash({ ...current, chapterId: lessonId, knowledgePointId }),
      authoringState: 'published_ready',
      placementVersion: { increment: 1 },
    } })
    if (updated.count !== 1) throw new LearningCoreError('invalid_state', '题目关联状态已变化')
    await tx.questionKnowledgePoint.create({ data: { questionId, knowledgePointId } })
    await tx.auditLog.create({ data: {
      userId: teacherId,
      auditType: 'question_authoring',
      targetType: 'question',
      targetId: questionId,
      action: 'bind_published_question',
      beforeValue: { authoringState: 'published_unbound', placementVersion: current.placementVersion },
      afterValue: { authoringState: 'published_ready', placementVersion: command.expectedPlacementVersion + 1 },
      isSuspicious: 0,
    } })
    return { questionRef: command.questionRef, authoringState: 'published_ready', contentVersion: current.contentVersion!, placementVersion: command.expectedPlacementVersion + 1 }
  }

  private async copyInTransaction(tx: QuestionAuthoringPrisma, command: CopyQuestionAsDraftCommand): Promise<CreatedQuestionDraft> {
    const scope = await this.scopes.authorizeContentScopeInTransaction(tx, command)
    const { teacherId, courseId } = idsForScope(scope, command)
    const sourceQuestionId = readCanonicalNumericLearningRef(command.questionRef, 'question')
    if (sourceQuestionId === null) throw new LearningCoreError('invalid_command', '题目复制请求无效')
    const commandHash = this.copyCommandHash(command)
    const replay = await this.readCopyReceipt(tx, scope.teacherRef, command, commandHash, courseId, teacherId)
    if (replay) return replay

    const pointer = await tx.question.findUnique({ where: { id: sourceQuestionId }, select: { id: true, questionBankId: true } })
    if (!pointer) throw new LearningCoreError('not_found', '题目不存在')
    const bank = await tx.questionBank.findUnique({ where: { id: pointer.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('not_found', '题目不存在')
    await this.lockBankAndQuestion(tx, bank.id, sourceQuestionId)
    const lockedReplay = await this.readCopyReceipt(tx, scope.teacherRef, command, commandHash, courseId, teacherId)
    if (lockedReplay) return lockedReplay

    const source = await tx.question.findUnique({ where: { id: sourceQuestionId }, select: questionForPublishSelect })
    if (!source || source.questionBankId !== bank.id || source.createdById !== teacherId || source.origin !== 'manual') throw new LearningCoreError('not_found', '题目不存在')
    if (!['published_unbound', 'published_ready'].includes(source.authoringState || '') || source.reviewStatus !== 'approved' || source.status !== 1
      || source.contentVersion === null || source.placementVersion === null || !isCompleteReviewedQuestionContent(source)) {
      throw new LearningCoreError('invalid_state', '仅可复制已发布题目')
    }

    await tx.questionAuthoringDraftReceipt.create({ data: {
      teacherRef: scope.teacherRef,
      idempotencyKey: command.context.idempotencyKey,
      commandHash,
    } })
    const copied = await tx.question.create({ data: {
      questionBankId: bank.id,
      type: source.type,
      title: source.title,
      content: cloneContent(source.content),
      analysis: source.analysis,
      correctAnswer: source.correctAnswer,
      difficulty: source.difficulty,
      status: 0,
      origin: 'manual',
      sourceLabel: source.sourceLabel,
      reviewStatus: 'pending_review',
      authoringState: 'draft',
      contentVersion: 1,
      placementVersion: 0,
      chapterId: null,
      knowledgePointId: null,
      createdById: teacherId,
    } })
    if (source.options.length > 0) {
      await tx.questionOption.createMany({ data: source.options.map(option => ({
        questionId: copied.id,
        label: option.label,
        content: option.content,
        isCorrect: option.isCorrect,
        sortOrder: option.sortOrder,
      })) })
    }
    await tx.questionAuthoringDraftReceipt.update({
      where: { teacherRef_idempotencyKey: { teacherRef: scope.teacherRef, idempotencyKey: command.context.idempotencyKey } },
      data: { questionId: copied.id },
    })
    await tx.auditLog.create({ data: {
      userId: teacherId,
      auditType: 'question_authoring',
      targetType: 'question',
      targetId: copied.id,
      action: 'copy_as_draft',
      beforeValue: { questionId: sourceQuestionId, authoringState: source.authoringState, contentVersion: source.contentVersion, placementVersion: source.placementVersion },
      afterValue: { questionId: copied.id, authoringState: 'draft', contentVersion: 1, placementVersion: 0 },
      isSuspicious: 0,
    } })
    return { bankRef: `question-bank:${bank.id}`, questionRef: `question:${copied.id}`, authoringState: 'draft', contentVersion: 1, placementVersion: 0 }
  }

  private async retireInTransaction(tx: QuestionAuthoringPrisma, command: RetirePublishedQuestionCommand): Promise<RetiredPublishedQuestion> {
    const scope = await this.scopes.authorizeContentScopeInTransaction(tx, command)
    const { teacherId, courseId } = idsForScope(scope, command)
    const questionId = readCanonicalNumericLearningRef(command.questionRef, 'question')
    if (questionId === null) throw new LearningCoreError('invalid_command', '题目停用请求无效')
    const commandHash = this.retireCommandHash(command)
    const replay = await this.readRetireReceipt(tx, scope.teacherRef, command, questionId, commandHash, courseId, teacherId)
    if (replay) return replay

    const pointer = await tx.question.findUnique({ where: { id: questionId }, select: { id: true, questionBankId: true } })
    if (!pointer) throw new LearningCoreError('not_found', '题目不存在')
    const bank = await tx.questionBank.findUnique({ where: { id: pointer.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('not_found', '题目不存在')
    await this.lockBankAndQuestion(tx, bank.id, questionId)
    const lockedReplay = await this.readRetireReceipt(tx, scope.teacherRef, command, questionId, commandHash, courseId, teacherId)
    if (lockedReplay) return lockedReplay

    const current = await tx.question.findUnique({ where: { id: questionId }, select: questionForPublishSelect })
    if (!current || current.questionBankId !== bank.id || current.createdById !== teacherId || current.origin !== 'manual') throw new LearningCoreError('not_found', '题目不存在')
    if (!['published_unbound', 'published_ready'].includes(current.authoringState || '') || current.reviewStatus !== 'approved' || current.status !== 1
      || current.contentVersion !== command.expectedContentVersion || current.placementVersion === null || !/^[a-f0-9]{64}$/.test(String(current.contentHash))) {
      throw new LearningCoreError('invalid_state', '题目停用状态已变化')
    }
    const updated = await tx.question.updateMany({ where: {
      id: questionId,
      questionBankId: bank.id,
      createdById: teacherId,
      origin: 'manual',
      authoringState: current.authoringState,
      reviewStatus: 'approved',
      status: 1,
      contentVersion: command.expectedContentVersion,
      placementVersion: current.placementVersion,
      reviewVersion: current.reviewVersion,
    }, data: {
      authoringState: 'retired',
      reviewStatus: 'retired',
      status: 2,
      reviewedById: teacherId,
      reviewedAt: new Date(),
      reviewVersion: { increment: 1 },
    } })
    if (updated.count !== 1) throw new LearningCoreError('invalid_state', '题目停用状态已变化')
    const reviewVersion = current.reviewVersion + 1
    await tx.questionReviewEvent.create({ data: {
      questionId,
      fromStatus: 'approved',
      toStatus: 'retired',
      contentHash: current.contentHash,
      reviewVersion,
      adminId: teacherId,
      adminRef: scope.teacherRef,
      reason: command.reason,
      idempotencyKey: command.context.idempotencyKey,
      commandHash,
    } })
    await tx.auditLog.create({ data: {
      userId: teacherId,
      auditType: 'question_authoring',
      targetType: 'question',
      targetId: questionId,
      action: 'retire_question',
      beforeValue: { authoringState: current.authoringState, contentVersion: current.contentVersion, placementVersion: current.placementVersion, reviewVersion: current.reviewVersion },
      afterValue: { authoringState: 'retired', contentVersion: current.contentVersion, placementVersion: current.placementVersion, reviewVersion },
      isSuspicious: 0,
    } })
    return { questionRef: command.questionRef, authoringState: 'retired', contentVersion: current.contentVersion, placementVersion: current.placementVersion }
  }

  private async lockBankAndQuestion(tx: QuestionAuthoringPrisma, bankId: number, questionId: number) {
    if (typeof tx.$queryRawUnsafe !== 'function') throw new LearningCoreError('dependency_unavailable', '题目发布锁暂不可用')
    await tx.$queryRawUnsafe('SELECT id FROM question_banks WHERE id = $1 FOR UPDATE', bankId)
    await tx.$queryRawUnsafe('SELECT id FROM questions WHERE id = $1 FOR UPDATE', questionId)
  }

  private async readPublishReceipt(
    tx: QuestionAuthoringPrisma,
    teacherRef: string,
    command: PublishQuestionDraftCommand,
    questionId: number,
    commandHash: string,
  ): Promise<PublishedQuestionDraft | undefined> {
    const receipt = await tx.questionReviewEvent.findUnique({ where: { adminRef_idempotencyKey: { adminRef: teacherRef, idempotencyKey: command.context.idempotencyKey } } })
    if (!receipt) return undefined
    if (receipt.commandHash !== commandHash) throw new LearningCoreError('idempotency_conflict', '题目发布幂等键与已有请求冲突')
    if (receipt.questionId !== questionId || receipt.toStatus !== 'approved' || !Number.isSafeInteger(receipt.reviewVersion) || receipt.reviewVersion < 1 || !/^[a-f0-9]{64}$/.test(receipt.contentHash)) {
      throw new LearningCoreError('invalid_state', '题目发布收据状态损坏')
    }
    return {
      questionRef: command.questionRef,
      authoringState: 'published_unbound',
      contentVersion: command.expectedContentVersion,
      reviewVersion: receipt.reviewVersion,
      contentHash: receipt.contentHash,
    }
  }

  private async readBindReceipt(
    tx: QuestionAuthoringPrisma,
    teacherRef: string,
    command: BindPublishedQuestionCommand,
    questionId: number,
    commandHash: string,
    courseId: number,
    teacherId: number,
  ): Promise<BoundPublishedQuestion | undefined> {
    const receipt = await tx.questionAuthoringDraftReceipt.findUnique({
      where: { teacherRef_idempotencyKey: { teacherRef, idempotencyKey: command.context.idempotencyKey } },
      select: { questionId: true, commandHash: true, question: { select: { questionBankId: true, createdById: true, origin: true } } },
    })
    if (!receipt) return undefined
    if (receipt.commandHash !== commandHash) throw new LearningCoreError('idempotency_conflict', '题目关联幂等键与已有请求冲突')
    if (receipt.questionId !== questionId || !receipt.question || receipt.question.createdById !== teacherId || receipt.question.origin !== 'manual') {
      throw new LearningCoreError('invalid_state', '题目关联收据损坏')
    }
    const bank = await tx.questionBank.findUnique({ where: { id: receipt.question.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('invalid_state', '题目关联收据范围损坏')
    const current = await tx.question.findUnique({ where: { id: questionId }, select: questionForPublishSelect })
    if (!current || current.questionBankId !== bank.id || current.authoringState !== 'published_ready'
      || current.chapterId !== readCanonicalNumericLearningRef(command.lessonRef, 'lesson')
      || current.knowledgePointId !== readCanonicalNumericLearningRef(command.primaryKnowledgePointRef, 'knowledge-point')
      || current.placementVersion !== command.expectedPlacementVersion + 1 || current.knowledgePoints.length !== 1
      || current.knowledgePoints[0].knowledgePointId !== current.knowledgePointId || current.contentVersion === null) {
      throw new LearningCoreError('invalid_state', '题目关联收据状态损坏')
    }
    return { questionRef: command.questionRef, authoringState: 'published_ready', contentVersion: current.contentVersion, placementVersion: current.placementVersion }
  }

  private async readCopyReceipt(
    tx: QuestionAuthoringPrisma,
    teacherRef: string,
    command: CopyQuestionAsDraftCommand,
    commandHash: string,
    courseId: number,
    teacherId: number,
  ): Promise<CreatedQuestionDraft | undefined> {
    return this.readDraftReceipt(tx, teacherRef, command as unknown as CreateQuestionDraftCommand, commandHash, courseId, teacherId)
  }

  private async readRetireReceipt(
    tx: QuestionAuthoringPrisma,
    teacherRef: string,
    command: RetirePublishedQuestionCommand,
    questionId: number,
    commandHash: string,
    courseId: number,
    teacherId: number,
  ): Promise<RetiredPublishedQuestion | undefined> {
    const receipt = await tx.questionReviewEvent.findUnique({ where: { adminRef_idempotencyKey: { adminRef: teacherRef, idempotencyKey: command.context.idempotencyKey } } })
    if (!receipt) return undefined
    if (receipt.commandHash !== commandHash) throw new LearningCoreError('idempotency_conflict', '题目停用幂等键与已有请求冲突')
    if (receipt.questionId !== questionId || receipt.toStatus !== 'retired') throw new LearningCoreError('invalid_state', '题目停用收据损坏')
    const current = await tx.question.findUnique({ where: { id: questionId }, select: questionForPublishSelect })
    if (!current || current.createdById !== teacherId || current.origin !== 'manual' || current.authoringState !== 'retired'
      || current.reviewStatus !== 'retired' || current.status !== 2 || current.contentVersion !== command.expectedContentVersion
      || current.placementVersion === null) throw new LearningCoreError('invalid_state', '题目停用收据状态损坏')
    const bank = await tx.questionBank.findUnique({ where: { id: current.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('invalid_state', '题目停用收据范围损坏')
    return { questionRef: command.questionRef, authoringState: 'retired', contentVersion: current.contentVersion, placementVersion: current.placementVersion }
  }

  private async readDraftReceipt(
    tx: QuestionAuthoringPrisma,
    teacherRef: string,
    command: CreateQuestionDraftCommand,
    commandHash: string,
    courseId: number,
    teacherId: number,
  ): Promise<CreatedQuestionDraft | undefined> {
    const receipt = await tx.questionAuthoringDraftReceipt.findUnique({
      where: { teacherRef_idempotencyKey: { teacherRef, idempotencyKey: command.context.idempotencyKey } },
      select: { questionId: true, commandHash: true, question: { select: { questionBankId: true, createdById: true, origin: true } } },
    })
    if (!receipt) return undefined
    if (receipt.commandHash !== commandHash) throw new LearningCoreError('idempotency_conflict', '题目草稿幂等键与已有请求冲突')
    const questionId = receipt.questionId
    if (typeof questionId !== 'number' || !Number.isSafeInteger(questionId) || questionId < 1 || !receipt.question
      || receipt.question.createdById !== teacherId || receipt.question.origin !== 'manual') {
      throw new LearningCoreError('invalid_state', '题目草稿创建收据损坏')
    }
    const bank = await tx.questionBank.findUnique({ where: { id: receipt.question.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('invalid_state', '题目草稿创建收据范围损坏')
    return { bankRef: `question-bank:${bank.id}`, questionRef: `question:${questionId}`, authoringState: 'draft', contentVersion: 1, placementVersion: 0 }
  }

  private async readReviseDraftReceipt(
    tx: QuestionAuthoringPrisma,
    teacherRef: string,
    command: ReviseQuestionDraftCommand,
    questionId: number,
    commandHash: string,
    courseId: number,
    teacherId: number,
  ): Promise<RevisedQuestionDraft | undefined> {
    const receipt = await tx.questionAuthoringDraftReceipt.findUnique({
      where: { teacherRef_idempotencyKey: { teacherRef, idempotencyKey: command.context.idempotencyKey } },
      select: { questionId: true, commandHash: true, question: { select: { questionBankId: true, createdById: true, origin: true } } },
    })
    if (!receipt) return undefined
    if (receipt.commandHash !== commandHash) throw new LearningCoreError('idempotency_conflict', '题目草稿幂等键与已有请求冲突')
    if (receipt.questionId !== questionId || !receipt.question || receipt.question.createdById !== teacherId || receipt.question.origin !== 'manual') {
      throw new LearningCoreError('invalid_state', '题目草稿修改收据损坏')
    }
    const bank = await tx.questionBank.findUnique({ where: { id: receipt.question.questionBankId }, select: { id: true, courseId: true } })
    if (!bank || bank.courseId !== courseId) throw new LearningCoreError('invalid_state', '题目草稿修改收据范围损坏')
    return {
      questionRef: command.questionRef,
      authoringState: 'draft',
      contentVersion: command.expectedContentVersion + 1,
      placementVersion: 0,
    }
  }

  private createCommandHash(command: CreateQuestionDraftCommand) {
    return this.hash({
      type: 'create_draft', actorRef: command.actor.actorId, classRef: command.classRef,
      bindingRef: command.bindingRef, courseRef: command.courseRef, draft: command.draft,
    })
  }

  private reviseCommandHash(command: ReviseQuestionDraftCommand) {
    return this.hash({
      type: 'revise_draft', actorRef: command.actor.actorId, classRef: command.classRef,
      bindingRef: command.bindingRef, courseRef: command.courseRef,
      questionRef: command.questionRef, expectedContentVersion: command.expectedContentVersion, draft: command.draft,
    })
  }

  private publishCommandHash(command: PublishQuestionDraftCommand) {
    return this.hash({
      type: 'publish_draft', actorRef: command.actor.actorId, classRef: command.classRef,
      bindingRef: command.bindingRef, courseRef: command.courseRef,
      questionRef: command.questionRef, expectedContentVersion: command.expectedContentVersion,
    })
  }

  private bindCommandHash(command: BindPublishedQuestionCommand) {
    return this.hash({
      type: 'bind_published_question', actorRef: command.actor.actorId, classRef: command.classRef,
      bindingRef: command.bindingRef, courseRef: command.courseRef, questionRef: command.questionRef,
      lessonRef: command.lessonRef, primaryKnowledgePointRef: command.primaryKnowledgePointRef,
      expectedPlacementVersion: command.expectedPlacementVersion,
    })
  }

  private copyCommandHash(command: CopyQuestionAsDraftCommand) {
    return this.hash({
      type: 'copy_as_draft', actorRef: command.actor.actorId, classRef: command.classRef,
      bindingRef: command.bindingRef, courseRef: command.courseRef, questionRef: command.questionRef,
    })
  }

  private retireCommandHash(command: RetirePublishedQuestionCommand) {
    return this.hash({
      type: 'retire_question', actorRef: command.actor.actorId, classRef: command.classRef,
      bindingRef: command.bindingRef, courseRef: command.courseRef, questionRef: command.questionRef,
      expectedContentVersion: command.expectedContentVersion, reason: command.reason,
    })
  }

  private toListItem(question: DraftQuestionRow, teacherId: number): QuestionAuthoringListItem {
    if (!Number.isSafeInteger(question.id) || question.id < 1 || !Number.isSafeInteger(question.createdById) || question.createdById < 1
      || !['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(question.type)
      || ![1, 2, 3].includes(question.difficulty) || !bounded(question.origin, 30)
      || (question.sourceLabel !== null && !bounded(question.sourceLabel, 200))) {
      throw new LearningCoreError('invalid_state', '题目作者列表记录损坏')
    }
    const decoded = decodeQuestionAuthoringRow(question)
    return {
      questionRef: `question:${question.id}`,
      title: listTitle(question.title),
      type: question.type,
      difficulty: question.difficulty as 1 | 2 | 3,
      origin: question.origin,
      ...(question.sourceLabel === null ? {} : { sourceLabel: question.sourceLabel }),
      authoringState: decoded.kind === 'legacy' ? 'legacy_locked' : decoded.state as Exclude<QuestionAuthoringListItem['authoringState'], 'legacy_locked'>,
      ...(decoded.kind === 'legacy' ? {} : { contentVersion: decoded.contentVersion, placementVersion: decoded.placementVersion }),
      isOwner: question.createdById === teacherId,
    }
  }

  private toDetail(question: DraftQuestionRow, teacherId: number): QuestionAuthoringDetail {
    if (!Number.isSafeInteger(question.id) || question.id < 1 || !Number.isSafeInteger(question.createdById) || question.createdById < 1
      || !['choice', 'single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(question.type)
      || ![1, 2, 3].includes(question.difficulty) || !bounded(question.title, 20_000)
      || !bounded(question.correctAnswer, 20_000) || !bounded(question.origin, 30)
      || (question.sourceLabel !== null && !bounded(question.sourceLabel, 200))
      || (question.analysis !== null && !bounded(question.analysis, 20_000))
      || !Array.isArray(question.options)
      || question.options.some(option => !bounded(option.label, 10) || !bounded(option.content, 20_000) || (option.isCorrect !== 0 && option.isCorrect !== 1))) {
      throw new LearningCoreError('invalid_state', '题目详情记录损坏')
    }
    const decoded = decodeQuestionAuthoringRow(question)
    return {
      questionRef: `question:${question.id}`,
      title: question.title,
      type: question.type,
      difficulty: question.difficulty as 1 | 2 | 3,
      origin: question.origin,
      ...(question.sourceLabel === null ? {} : { sourceLabel: question.sourceLabel }),
      authoringState: decoded.kind === 'legacy' ? 'legacy_locked' : decoded.state as Exclude<QuestionAuthoringDetail['authoringState'], 'legacy_locked'>,
      ...(decoded.kind === 'legacy' ? {} : { contentVersion: decoded.contentVersion, placementVersion: decoded.placementVersion }),
      isOwner: question.createdById === teacherId,
      options: question.options.map(option => ({ label: option.label, content: option.content, isCorrect: option.isCorrect === 1 })),
      correctAnswer: question.correctAnswer,
      ...(question.analysis === null ? {} : { analysis: question.analysis }),
    }
  }

  private hash(value: unknown) { return createHash('sha256').update(canonicalJson(value)).digest('hex') }
}

const questionForPublishSelect = {
  id: true, questionBankId: true, createdById: true, type: true, title: true, content: true, correctAnswer: true, analysis: true, difficulty: true,
  chapterId: true, knowledgePointId: true, origin: true, sourceLabel: true, reviewStatus: true, reviewVersion: true,
  contentHash: true, authoringState: true, contentVersion: true, placementVersion: true, status: true,
  options: { select: { label: true, content: true, isCorrect: true, sortOrder: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
  knowledgePoints: { select: { knowledgePointId: true } },
}

const questionForListSelect = {
  id: true,
  createdById: true,
  type: true,
  title: true,
  difficulty: true,
  origin: true,
  sourceLabel: true,
  authoringState: true,
  contentVersion: true,
  placementVersion: true,
  chapterId: true,
  knowledgePointId: true,
}

const questionForDetailSelect = {
  id: true,
  questionBankId: true,
  createdById: true,
  type: true,
  title: true,
  correctAnswer: true,
  analysis: true,
  difficulty: true,
  origin: true,
  sourceLabel: true,
  authoringState: true,
  contentVersion: true,
  placementVersion: true,
  chapterId: true,
  knowledgePointId: true,
  options: { select: { label: true, content: true, isCorrect: true }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
}

function uniqueConflict(error: unknown) { return (error as { code?: unknown })?.code === 'P2002' }
function bounded(value: unknown, max: number) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max }
function listTitle(value: unknown) {
  if (!bounded(value, 20_000)) throw new LearningCoreError('invalid_state', '题目作者列表记录损坏')
  return Array.from((value as string).trim()).slice(0, 200).join('')
}
function cursorId(value: string) {
  const match = /^q1:([1-9]\d*)$/.exec(value)
  const parsed = match ? Number(match[1]) : NaN
  if (!Number.isSafeInteger(parsed)) throw new LearningCoreError('invalid_command', '题目列表游标无效')
  return parsed
}
function idsForScope(scope: { teacherRef: string; classRef: string; bindingRef: string; courseRef: string }, command: QuestionContentAuthoringScopeCommand) {
  if (scope.teacherRef !== command.actor.actorId || scope.classRef !== command.classRef || scope.bindingRef !== command.bindingRef || scope.courseRef !== command.courseRef) {
    throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化')
  }
  const teacherId = readCanonicalNumericLearningRef(scope.teacherRef, 'teacher')
  const courseId = readCanonicalNumericLearningRef(scope.courseRef, 'course')
  if (teacherId === null || courseId === null) throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化')
  return { teacherId, courseId }
}
function dependency(error: unknown, message = '教师题目草稿暂不可用'): LearningCoreError {
  if (error instanceof LearningCoreError) return error
  return new LearningCoreError('dependency_unavailable', message)
}
function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return `{${Object.keys(value as Record<string, unknown>).sort().map(key => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(',')}}`
  }
  throw new LearningCoreError('invalid_command', '题目草稿内容无效')
}
function cloneContent(value: Record<string, unknown>) {
  try {
    const copied = JSON.parse(JSON.stringify(value))
    if (!copied || typeof copied !== 'object' || Array.isArray(copied) || Object.getPrototypeOf(copied) !== Object.prototype) throw new Error('invalid')
    return copied
  } catch {
    throw new LearningCoreError('invalid_state', '题目复制内容损坏')
  }
}
