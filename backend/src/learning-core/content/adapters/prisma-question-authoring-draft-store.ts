import { LearningCoreError } from '../../public/v1/errors'
import type { CreatedQuestionDraft, QuestionAuthoringDraftStore, QuestionDraftInput } from '../implementation/question-authoring-owner'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { QuestionContentAuthoringScopeCommand } from '../implementation/question-authoring-scope'
import { PrismaQuestionAuthoringScopeGuard } from './prisma-question-authoring-scope-guard'

type QuestionAuthoringPrisma = {
  $transaction<T>(work: (tx: QuestionAuthoringPrisma) => Promise<T>): Promise<T>
  questionBank: {
    findUnique(args: unknown): Promise<{ id: number } | null>
    create(args: unknown): Promise<{ id: number }>
  }
  question: { create(args: unknown): Promise<{ id: number }> }
}

/** Prisma write adapter for QuestionAuthoring's single draft creation path. */
export class PrismaQuestionAuthoringDraftStore implements QuestionAuthoringDraftStore {
  constructor(private readonly prisma: QuestionAuthoringPrisma, private readonly scopes: PrismaQuestionAuthoringScopeGuard) {}

  async createDraft(input: { command: QuestionContentAuthoringScopeCommand; draft: QuestionDraftInput }): Promise<CreatedQuestionDraft> {
    try {
      return await this.prisma.$transaction(tx => this.createInTransaction(tx, input))
    } catch (error) {
      if (!uniqueConflict(error)) throw dependency(error)
      try {
        return await this.prisma.$transaction(async tx => {
          const scope = await this.scopes.authorizeContentScopeInTransaction(tx, input.command)
          const { teacherId, courseId } = idsForScope(scope, input.command)
          const bank = await tx.questionBank.findUnique({ where: { courseId }, select: { id: true } })
          if (!bank) throw new LearningCoreError('dependency_unavailable', '题库创建冲突后无法读取')
          return this.createQuestion(tx, bank.id, teacherId, input.draft)
        })
      } catch (retryError) {
        throw dependency(retryError)
      }
    }
  }

  private async createInTransaction(tx: QuestionAuthoringPrisma, input: { command: QuestionContentAuthoringScopeCommand; draft: QuestionDraftInput }) {
    const scope = await this.scopes.authorizeContentScopeInTransaction(tx, input.command)
    const { teacherId, courseId } = idsForScope(scope, input.command)
    const existing = await tx.questionBank.findUnique({ where: { courseId }, select: { id: true } })
    const bank = existing ?? await tx.questionBank.create({ data: {
      name: '课程题库',
      courseId,
      status: 1,
      createdById: teacherId,
    } })
    return this.createQuestion(tx, bank.id, teacherId, input.draft)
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
}

function uniqueConflict(error: unknown) { return (error as { code?: unknown })?.code === 'P2002' }
function idsForScope(scope: { teacherRef: string; classRef: string; bindingRef: string; courseRef: string }, command: QuestionContentAuthoringScopeCommand) {
  if (scope.teacherRef !== command.actor.actorId || scope.classRef !== command.classRef || scope.bindingRef !== command.bindingRef || scope.courseRef !== command.courseRef) {
    throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化')
  }
  const teacherId = readCanonicalNumericLearningRef(scope.teacherRef, 'teacher')
  const courseId = readCanonicalNumericLearningRef(scope.courseRef, 'course')
  if (teacherId === null || courseId === null) throw new LearningCoreError('invalid_state', '教师题目发布授权范围已变化')
  return { teacherId, courseId }
}
function dependency(error: unknown): LearningCoreError {
  if (error instanceof LearningCoreError) return error
  return new LearningCoreError('dependency_unavailable', '教师题目草稿暂不可用')
}
