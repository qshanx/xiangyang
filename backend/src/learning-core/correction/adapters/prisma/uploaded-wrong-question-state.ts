import { Prisma, type PrismaClient } from '@prisma/client'
import { withProgressHistory } from '../../implementation/wrong-question-progress-history'
import { photoQuestionIdentity, photoStoredQuestionIdentity } from '../../implementation/photo-question-identity'
import { LearningCoreError } from '../../../public/v1/errors'
import type { WrongQuestionNotebookOwner, WrongQuestionCoachingOwner, PhotoCollectionOwner } from '../../public/v1'

type Store = Pick<Prisma.TransactionClient, 'wrongQuestion'>
type OwnedQuestion = { id: number; userId: number }
type CoachingChange = { expected: Prisma.JsonValue | null; next: Prisma.InputJsonValue }

export const IMAGE_FIRST_WRONG_QUESTION_TITLE = '上传的原题（请查看图片）'

export function createPrismaWrongQuestionCoachingOwner(prisma: PrismaClient): WrongQuestionCoachingOwner {
  return { async save(userId, id, expected, next, transaction) {
    const saved = await saveUploadedCoaching((transaction || prisma) as Store, { userId, id }, { expected: expected as Prisma.JsonValue | null, next: next as Prisma.InputJsonValue })
    if (saved.count !== 1) throw new LearningCoreError('idempotency_conflict', '学习进度已更新，请同步后继续')
    return saved.coachingState
  } }
}

export function createUploadedWrongQuestion(store: Store, input: {
  userId: number; questionId: number; userAnswer: string; correctAnswer: string
  errorReason: string; remediation: string; analysis: string; difficulty: number
  sourceVersion: string; sourceContextRef?: string; card: Prisma.InputJsonValue; coaching: Prisma.InputJsonValue | null; notebookId?: number | null
}) {
  const now = new Date()
  return store.wrongQuestion.create({ data: {
    userId: input.userId, questionId: input.questionId, sourceType: 'student_upload',
    userAnswer: input.userAnswer, correctAnswer: input.correctAnswer,
    errorReason: input.errorReason.slice(0, 50),
    errorReasonDetail: `${input.remediation}\n\n${input.analysis}`.slice(0, 20_000),
    difficulty: input.difficulty, wrongCount: 1, isMastered: 0, lastWrongAt: now,
    correctionStatus: 'pending', stateVersion: 1, errorOccurrenceCount: 1, lastOccurredAt: now,
    ...(input.sourceContextRef ? { sourceContextRef: input.sourceContextRef } : {}),
    sourceVersion: input.sourceVersion, sourceContentVersion: input.sourceVersion,
    ...(input.notebookId !== undefined ? { notebookId: input.notebookId } : {}),
    uploadCoachCard: input.card, coachingState: input.coaching === null ? Prisma.DbNull : withProgressHistory(null, input.coaching, { created: true, now }),
  } })
}

export function createPrismaPhotoCollectionOwner(_prisma: PrismaClient): PhotoCollectionOwner {
  return { async findDuplicate(input, transaction) {
    const identity = photoQuestionIdentity(input.card)
    if (!identity) return null
    const tx = transaction as Prisma.TransactionClient
    // A separate SELECT after the lock sees the previous collector's committed row at READ COMMITTED.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`photo-question:${input.userId}:${identity}`}, 0))`
    const rows = await tx.wrongQuestion.findMany({
      where: { userId: input.userId, photoSupersededAt: null },
      select: { id: true, uploadCoachCard: true, question: { select: {
        title: true, type: true, content: true, subject: { select: { name: true } },
        options: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { label: true, content: true } },
      } } },
      orderBy: { id: 'asc' },
    })
    const duplicate = rows.find(row => photoStoredQuestionIdentity(row) === identity)
    if (duplicate) return { id: duplicate.id }
    const saved = await tx.photoSavedQuestion.findMany({ where: { userId: input.userId, candidate: { status: 'collected' } }, select: { candidateId: true, candidate: { select: { card: true } } } })
    const matching = saved.find(row => photoQuestionIdentity(row.candidate.card) === identity)
    return matching ? { savedCandidateId: matching.candidateId } : null
  }, async create(input, transaction) {
    const tx = transaction as Prisma.TransactionClient
    if (input.notebookId !== null) {
      const notebook = await tx.studentWrongQuestionNotebook.findFirst({ where: { id: input.notebookId, userId: input.userId }, select: { id: true } })
      if (!notebook) throw new LearningCoreError('not_found', '错题本不存在')
    }
    return createUploadedWrongQuestion(tx, { ...input, card: input.card as Prisma.InputJsonValue, coaching: null })
  }, async supersede(input, transaction) {
    const tx = transaction as Prisma.TransactionClient
    return tx.wrongQuestion.updateMany({ where: { userId: input.userId, id: { in: input.wrongQuestionIds } }, data: { photoSupersededAt: input.supersededAt } })
  } }
}

/** Private persistence boundary for the already-authorized upload coach.
 * Callers supply their existing transaction so training claims and corrections
 * commit together. Every transition remains scoped to the learner.
 */
export async function saveUploadedCoaching(store: Store, question: OwnedQuestion, change: CoachingChange) {
  const coachingState = withProgressHistory(change.expected, change.next)
  const result = await store.wrongQuestion.updateMany({
    where: { ...question, coachingState: { equals: change.expected ?? Prisma.DbNull } },
    data: { coachingState },
  })
  return { ...result, coachingState }
}

export async function recordUploadedPracticeResult(
  store: Store,
  question: OwnedQuestion,
  result: { correct: boolean; fiveQuestionTraining: boolean; coaching?: CoachingChange },
) {
  const data = {
    wrongCount: result.correct ? 0 : 1,
    isMastered: result.fiveQuestionTraining && result.correct ? 1 : 0,
    masteredAt: result.fiveQuestionTraining && result.correct ? new Date() : null,
    correctionStatus: result.correct ? 'resolved' : 'pending',
    resolvedAt: result.correct ? new Date() : null,
  }
  if (result.coaching) {
    return store.wrongQuestion.updateMany({
      where: { ...question, coachingState: { equals: result.coaching.expected ?? Prisma.DbNull } },
      data: { ...data, coachingState: withProgressHistory(result.coaching.expected, result.coaching.next, { passed: result.correct }) },
    })
  }
  await store.wrongQuestion.update({ where: question, data })
  return { count: 1 }
}

export async function saveUploadedCoachCard(store: Store, question: OwnedQuestion, card: Prisma.InputJsonValue) {
  const row = await store.wrongQuestion.findFirst({ where: question, select: { uploadCoachCard: true } })
  if (!row) throw new LearningCoreError('not_found', '错题不存在')
  const tags = (row.uploadCoachCard as any)?.knowledgeTags
  const recognition = (row.uploadCoachCard as any)?.knowledgeTagRecognition
  const next = card && typeof card === 'object' && !Array.isArray(card)
    ? { ...card, ...(tags?.revision || tags?.recognizedQuestion ? { knowledgeTags: tags } : {}), ...(recognition ? { knowledgeTagRecognition: recognition } : {}) } : card
  const result = await store.wrongQuestion.updateMany({ where: { ...question, uploadCoachCard: { equals: row.uploadCoachCard ?? Prisma.DbNull } }, data: { uploadCoachCard: next } })
  if (result.count !== 1) throw new LearningCoreError('idempotency_conflict', '题目已更新，请重试')
  return result
}

/** Private annotations use the correction owner's existing JSON persistence boundary. */
export function finishUploadedKnowledgeTagRecognition(store: Store, question: OwnedQuestion, change: {
  expectedCard: Prisma.JsonValue; expectedUpdatedAt: Date; status: string; recognizedQuestion?: Prisma.InputJsonObject
}) {
  const card = change.expectedCard && typeof change.expectedCard === 'object' && !Array.isArray(change.expectedCard) ? change.expectedCard : {}
  const previous = card.knowledgeTags
  const tags = previous && typeof previous === 'object' && !Array.isArray(previous) ? previous : {}
  return store.wrongQuestion.updateMany({
    where: { ...question, updatedAt: change.expectedUpdatedAt, uploadCoachCard: { equals: change.expectedCard ?? Prisma.DbNull } },
    data: { uploadCoachCard: { ...card, knowledgeTagRecognition: change.status,
      ...(change.recognizedQuestion ? { knowledgeTags: { ...tags, recognizedQuestion: change.recognizedQuestion } } : {}),
    } },
  })
}

export function saveUploadedKnowledgeTags(store: Store, question: OwnedQuestion, change: {
  expectedCard: Prisma.JsonValue | null; expectedUpdatedAt: Date
  tags: Prisma.InputJsonObject & { labels: string[] }
}) {
  const card = change.expectedCard && typeof change.expectedCard === 'object' && !Array.isArray(change.expectedCard) ? change.expectedCard : {}
  return store.wrongQuestion.updateMany({
    where: { ...question, updatedAt: change.expectedUpdatedAt, uploadCoachCard: { equals: change.expectedCard ?? Prisma.DbNull } },
    data: { uploadCoachCard: { ...card, knowledgeTags: change.tags, knowledgeTagRecognition: 'completed' } },
  })
}

export function createPrismaWrongQuestionNotebookOwner(prisma: PrismaClient): WrongQuestionNotebookOwner {
  return {
    assign(userId, wrongQuestionIds, notebookId) {
      return prisma.$transaction(async tx => {
        const book = await tx.studentWrongQuestionNotebook.findFirst({ where: { userId, id: notebookId }, select: { id: true, name: true } })
        if (!book) throw new LearningCoreError('not_found', '错题本不存在')
        const ownedCount = await tx.wrongQuestion.count({ where: { userId, id: { in: wrongQuestionIds } } })
        if (ownedCount !== wrongQuestionIds.length) throw new LearningCoreError('not_found', '错题不存在')
        const assigned = await tx.wrongQuestion.updateMany({ where: { userId, id: { in: wrongQuestionIds } }, data: { notebookId } })
        if (assigned.count !== wrongQuestionIds.length) throw new LearningCoreError('not_found', '错题不存在')
        const count = await tx.wrongQuestion.count({ where: { userId, notebookId } })
        return { ...book, count }
      })
    },
  }
}
