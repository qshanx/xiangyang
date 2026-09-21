import { hasCompleteFiveStepReflectionAnswers } from '../implementation/five-step-reflection-answers'
import { Inject, Injectable } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../public/v1'
import type {
  CompletedAssessmentEvidence,
  LessonFiveStepStore,
  LessonFiveStepTransaction,
  StoredFiveStepEvent,
  StoredFiveStepLearning,
  WrongQuestionResolution,
} from '../implementation/lesson-five-step-store.port'

type PrismaTx = PrismaClient | Parameters<Parameters<PrismaClient['$transaction']>[0]>[0]

/**
 * Prisma persistence for the lesson five-step progress spine. Reads of other
 * owners (assessments, rounds, wrong questions, reflections) are evidence
 * queries only — the spine never mutates them.
 */
@Injectable()
export class PrismaLessonFiveStepStore implements LessonFiveStepStore {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  transaction<T>(work: (tx: LessonFiveStepTransaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(prisma => Promise.resolve(work(this.for(prisma as PrismaTx))))
  }

  private for(prisma: PrismaTx): LessonFiveStepTransaction {
    return {
      findLesson: async ({ lessonId }) => {
        const lesson = await prisma.chapter.findFirst({ where: { id: lessonId, type: 'lesson' }, select: { id: true, title: true, courseId: true } })
        return lesson ?? null
      },
      listKnowledgePointIds: async ({ lessonId }) => {
        const points = await prisma.knowledgePoint.findMany({ where: { chapterId: lessonId }, orderBy: { sortOrder: 'asc' }, select: { id: true } })
        return points.map(point => point.id)
      },
      findLatestLearning: async ({ learnerId, lessonId }) => {
        const row = await prisma.lessonFiveStepLearning.findFirst({ where: { learnerId, lessonId }, orderBy: { attempt: 'desc' } })
        return row ? mapLearning(row) : null
      },
      countAttempts: async ({ learnerId, lessonId }) => prisma.lessonFiveStepLearning.count({ where: { learnerId, lessonId } }),
      createLearning: async ({ learnerId, courseId, lessonId, attempt }) => {
        const row = await prisma.lessonFiveStepLearning.create({ data: { learnerId, courseId, lessonId, attempt, state: 'active', currentStep: 1, revision: 1 } })
        return mapLearning(row)
      },
      updateLearning: async ({ id, currentStep, state, revision, completedAt }) => {
        await prisma.lessonFiveStepLearning.update({ where: { id }, data: { currentStep, state, revision, completedAt, lastTransitionAt: new Date() } })
      },
      findEvents: async ({ learningId }) => {
        const rows = await prisma.lessonFiveStepLearningEvent.findMany({ where: { lessonFiveStepLearningId: learningId }, orderBy: { revision: 'asc' } })
        return rows.map(mapEvent)
      },
      insertEvent: async input => {
        const row = await prisma.lessonFiveStepLearningEvent.create({
          data: {
            lessonFiveStepLearningId: input.lessonFiveStepLearningId,
            revision: input.revision,
            step: input.step,
            transition: input.transition,
            assessmentRef: input.assessmentRef ?? null,
            summary: (input.summary ?? undefined) as never,
            occurredAt: new Date(),
          },
        })
        return mapEvent(row)
      },
      findPreviousLearningConversation: async ({ learnerId, courseId }) => {
        const rounds = await prisma.learningRound.findMany({
          where: { learnerId, courseId, lessonId: { not: null } },
          orderBy: { updatedAt: 'desc' },
          select: { id: true, lessonId: true, knowledgePointId: true, updatedAt: true },
          take: 10,
        })
        for (const round of rounds) {
          if (round.lessonId === null) continue
          try {
            const attempt = await prisma.learningRoundStreamAttempt.findFirst({
              where: { roundId: round.id, chatSessionId: { not: null } },
              orderBy: { id: 'desc' },
              select: { chatSessionId: true },
            })
            if (!attempt?.chatSessionId) continue
            const chatSession = await prisma.chatSession.findUnique({
              where: { id: attempt.chatSessionId },
              select: { totalMessages: true },
            })
            if (!chatSession || chatSession.totalMessages < 1) continue
            return { lessonId: round.lessonId, knowledgePointId: round.knowledgePointId, chatSessionId: attempt.chatSessionId, chatTotalMessages: chatSession.totalMessages, updatedAt: round.updatedAt }
          } catch {
            // Round exists but its chat linkage cannot be read: surface a
            // retryable failure instead of masquerading as first learning.
            throw new LearningCoreError('dependency_unavailable', '上次学习会话读取失败，请稍后重试')
          }
        }
        return null
      },
      findCompletedAssessment: async ({ learnerId, lessonId, kind }): Promise<CompletedAssessmentEvidence | null> => {
        const row = await prisma.learningAssessment.findFirst({
          where: { learnerId, lessonId, kind, state: 'completed' },
          orderBy: { completedAt: 'desc' },
          select: { assessmentRef: true, knowledgePointId: true, learningRoundId: true, questionSnapshot: true, outcomeSnapshot: true },
        })
        if (!row) return null
        const snapshot = row.questionSnapshot as { questions?: Array<{ questionRef?: unknown }> } | null
        if (kind === 'post_class' && (!Array.isArray(snapshot?.questions)
          || snapshot.questions.some(item => typeof item?.questionRef !== 'string'))) {
          throw new LearningCoreError('invalid_state', '课后小测题目证据不完整，暂不能确认完成')
        }
        const questionRefs = Array.isArray(snapshot?.questions)
          ? snapshot.questions.map(item => (typeof item?.questionRef === 'string' ? item.questionRef : null)).filter((ref): ref is string => ref !== null)
          : []
        const outcome = row.outcomeSnapshot as CompletedAssessmentEvidence['outcome']
        return { assessmentRef: row.assessmentRef, knowledgePointId: row.knowledgePointId, learningRoundId: row.learningRoundId, questionRefs, outcome }
      },
      findLatestCompletedLessonRound: async ({ learnerId, lessonId }) => {
        const round = await prisma.learningRound.findFirst({
          where: { learnerId, lessonId, state: 'completed' },
          orderBy: { updatedAt: 'desc' },
          select: { id: true },
        })
        return round?.id ?? null
      },
      findUnresolvedWrongQuestions: async ({ learnerId, questionIds, assessmentRef }): Promise<WrongQuestionResolution[]> => {
        const requiredIds = [...new Set(questionIds)]
        const missing = () => requiredIds.map(questionId => ({ questionId, resolved: false }))
        // A correction is evidence for a specific completed assessment, not
        // any historical attempt at the same question. Missing scope fails closed.
        if (!assessmentRef) return missing()
        const assessment = await prisma.learningAssessment.findFirst({
          where: { learnerId, assessmentRef, kind: 'post_class', state: 'completed' },
          select: { id: true },
        })
        if (!assessment) return missing()
        const rows = await prisma.wrongQuestion.findMany({
          where: { userId: learnerId, questionId: { in: requiredIds }, sourceType: 'learning_assessment', sourceId: assessment.id },
          select: { questionId: true, resolvedAt: true, isMastered: true, correctionStatus: true },
          orderBy: { id: 'desc' },
        })
        return requiredIds.map(questionId => {
          const questionRows = rows.filter(row => row.questionId === questionId)
          return {
            questionId,
            // Do not let a newer "resolved" row erase contradictory evidence.
            // Every record for this assessment obligation must independently
            // prove resolution before step four can advance.
            resolved: questionRows.length > 0 && questionRows.every(row =>
              row.resolvedAt != null || row.isMastered === 1 || row.correctionStatus === 'resolved',
            ),
          }
        })
      },
      hasLessonReflection: async ({ learnerId, lessonId, learningId }) => {
        const hasAnswers = async (cardId: number) => {
          const records = await prisma.reflectionRecord.findMany({ where: { reflectionCardId: cardId }, select: { answers: true } })
          return records.some(record => hasCompleteFiveStepReflectionAnswers(record.answers))
        }
        const learning = await prisma.lessonFiveStepLearning.findFirst({
          where: { id: learningId, learnerId, lessonId }, select: { id: true, attempt: true, createdAt: true },
        })
        if (!learning) return false
        const fiveStepCard = await prisma.reflectionCard.findFirst({
          where: { userId: learnerId, status: 1, lessonFiveStepLearningId: learning.id },
          select: { id: true },
        })
        if (fiveStepCard) return hasAnswers(fiveStepCard.id)
        const unboundAttemptCard = await prisma.reflectionCard.findFirst({
          where: {
            userId: learnerId,
            status: 1,
            lessonFiveStepLearningId: null,
            title: `课时五步反思·lesson:${lessonId}:attempt:${learning.attempt}`,
          },
          select: { id: true },
        })
        if (unboundAttemptCard) return hasAnswers(unboundAttemptCard.id)
        const legacyFiveStepCard = await prisma.reflectionCard.findFirst({
          where: {
            userId: learnerId,
            status: 1,
            lessonFiveStepLearningId: null,
            title: `课时五步反思·lesson:${lessonId}`,
            createdAt: { gte: learning.createdAt },
          },
          select: { id: true },
        })
        return legacyFiveStepCard !== null && hasAnswers(legacyFiveStepCard.id)
      },
      questionTypeDistribution: async ({ lessonId }) => {
        const rows = await prisma.question.groupBy({ by: ['type'], where: { chapterId: lessonId, reviewStatus: 'approved', status: 1 }, _count: { _all: true } })
        const distribution: Record<string, number> = {}
        for (const row of rows) distribution[row.type] = row._count._all
        return distribution
      },
    }
  }
}

function mapLearning(row: { id: number; learnerId: number; courseId: number; lessonId: number; attempt: number; state: string; currentStep: number; revision: number; lastTransitionAt: Date; completedAt: Date | null }): StoredFiveStepLearning {
  return { id: row.id, learnerId: row.learnerId, courseId: row.courseId, lessonId: row.lessonId, attempt: row.attempt, state: row.state, currentStep: row.currentStep, revision: row.revision, lastTransitionAt: row.lastTransitionAt, completedAt: row.completedAt }
}

function mapEvent(row: { id: number; lessonFiveStepLearningId: number; revision: number; step: number; transition: string; assessmentRef: string | null; summary: unknown; occurredAt: Date }): StoredFiveStepEvent {
  return { id: row.id, lessonFiveStepLearningId: row.lessonFiveStepLearningId, revision: row.revision, step: row.step, transition: row.transition, assessmentRef: row.assessmentRef, summary: row.summary, occurredAt: row.occurredAt }
}
