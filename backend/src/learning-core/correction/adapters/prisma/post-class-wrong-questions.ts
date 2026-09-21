import { createHash } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import { LearningCoreError } from '../../../public/v1/errors'

/** Trusted assessment results enter the correction owner before reflection unlocks. */
export async function ensurePostClassWrongQuestions(prisma: Pick<PrismaClient, '$transaction'>, learnerId: number, assessmentRef: string, items: Array<{ questionRef: string; status: string; correctAnswer?: string }>) {
  const incorrect = items
    .filter(item => item.status === 'incorrect')
    .map(item => ({ item, questionId: Number(/^question:([1-9]\d*)$/.exec(item.questionRef)?.[1] ?? 0) }))
    .filter(({ questionId }) => Number.isSafeInteger(questionId) && questionId >= 1)
    .sort((left, right) => left.questionId - right.questionId)
  if (!incorrect.length) return
  await prisma.$transaction(async tx => {
    const row = await tx.learningAssessment.findFirst({ where: { learnerId, assessmentRef }, select: { id: true, kind: true, answerSnapshot: true } })
    if (!row || row.kind !== 'post_class') return
    const answers = new Map((Array.isArray(row.answerSnapshot) ? row.answerSnapshot as Array<{ questionRef: string; answer: string }> : []).map(answer => [answer.questionRef, answer.answer]))
    let changed = false
    for (const { item, questionId } of incorrect) {
      await tx.$executeRawUnsafe(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        `post-class-wrong-question:v1:${learnerId}:${questionId}`,
      )
      const existing = await tx.wrongQuestion.findFirst({
        where: { userId: learnerId, questionId },
        select: { id: true, sourceType: true, sourceId: true, wrongCount: true, correctionStatus: true, stateVersion: true, errorOccurrenceCount: true, sourceVersion: true },
      })
      const sameAssessment = existing?.sourceType === 'learning_assessment' && existing.sourceId === row.id
      const initialized = existing !== null && (existing.correctionStatus === 'pending' || existing.correctionStatus === 'resolved')
        && Number.isSafeInteger(existing.stateVersion) && existing.stateVersion! >= 1
        && Number.isSafeInteger(existing.errorOccurrenceCount) && existing.errorOccurrenceCount! >= 1
        && typeof existing.sourceVersion === 'string' && /^[a-f0-9]{64}$/.test(existing.sourceVersion)
      if (sameAssessment && initialized) continue
      const occurredAt = new Date()
      const sourceContextRef = assessmentRef
      const sourceContentVersion = hash({ owner: 'post-class-assessment.lifecycle.content.v1', assessmentRef, questionRef: item.questionRef })
      const stateVersion = initialized ? existing!.stateVersion! + (sameAssessment ? 0 : 1) : 1
      const errorOccurrenceCount = initialized
        ? existing!.errorOccurrenceCount! + (sameAssessment ? 0 : 1)
        : Math.max((existing?.wrongCount ?? 0) + (sameAssessment ? 0 : 1), 1)
      if (existing) {
        const updated = await tx.wrongQuestion.updateMany({ where: {
          id: existing.id,
          userId: learnerId,
          sourceType: existing.sourceType,
          sourceId: existing.sourceId,
          stateVersion: existing.stateVersion,
        }, data: {
          sourceType: 'learning_assessment',
          sourceId: row.id,
          userAnswer: answers.get(item.questionRef) ?? '',
          correctAnswer: item.correctAnswer ?? '',
          ...(sameAssessment ? {} : { wrongCount: { increment: 1 } }),
          isMastered: 0,
          masteredAt: null,
          correctionStatus: 'pending',
          resolvedAt: null,
          lastWrongAt: occurredAt,
          stateVersion,
          errorOccurrenceCount,
          lastOccurredAt: occurredAt,
          sourceVersion: hash({ id: existing.id, version: stateVersion, status: 'pending', count: errorOccurrenceCount, sourceContextRef, sourceContentVersion }),
          sourceContextRef,
          sourceContentVersion,
        } })
        if (updated.count !== 1) {
          const replay = await tx.wrongQuestion.findFirst({
            where: { id: existing.id, userId: learnerId, sourceType: 'learning_assessment', sourceId: row.id },
            select: { correctionStatus: true, stateVersion: true, errorOccurrenceCount: true, sourceVersion: true },
          })
          if (replay && (replay.correctionStatus === 'pending' || replay.correctionStatus === 'resolved')
            && Number.isSafeInteger(replay.stateVersion) && replay.stateVersion! >= 1
            && Number.isSafeInteger(replay.errorOccurrenceCount) && replay.errorOccurrenceCount! >= 1
            && typeof replay.sourceVersion === 'string' && /^[a-f0-9]{64}$/.test(replay.sourceVersion)) continue
          throw new LearningCoreError('invalid_state', '错题状态已更新，请重试')
        }
      } else {
        const created = await tx.wrongQuestion.create({ data: {
          userId: learnerId,
          questionId,
          sourceType: 'learning_assessment',
          sourceId: row.id,
          userAnswer: answers.get(item.questionRef) ?? '',
          correctAnswer: item.correctAnswer ?? '',
          wrongCount: 1,
          isMastered: 0,
          correctionStatus: 'pending',
          lastWrongAt: occurredAt,
          stateVersion,
          errorOccurrenceCount,
          lastOccurredAt: occurredAt,
          sourceContextRef,
          sourceContentVersion,
        } })
        await tx.wrongQuestion.update({ where: { id: created.id }, data: {
          sourceVersion: hash({ id: created.id, version: stateVersion, status: 'pending', count: errorOccurrenceCount, sourceContextRef, sourceContentVersion }),
        } })
      }
      changed = true
    }
    if (changed) {
      await tx.wrongQuestionBookRevision.upsert({
        where: { userId: learnerId }, create: { userId: learnerId, revision: 1 }, update: { revision: { increment: 1 } },
      })
    }
  })
}

function hash(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}
