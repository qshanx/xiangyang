import type { Prisma } from '@prisma/client'
import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../../public/v1/errors'
import { PRIVATE_COACH_CARD_ORIGIN, type CoachCardWrongQuestionOwner } from '../../public/v1/coach-card-wrong-question-owner.interface'

const sourceType = PRIVATE_COACH_CARD_ORIGIN
const bankName = 'AI 教练私有错题原卡'

type CoachCardContent = {
  type: string
  title: string
  correctAnswer: string
  options: Array<{ label: string; content: string }>
}

function hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }

function contentHash(ref: string, question: CoachCardContent) {
  return hash({ ref, type: question.type, title: question.title, correctAnswer: question.correctAnswer,
    options: question.options.map(({ label, content }) => ({ label, content })) })
}

/** A saved private card is authoritative for its owner's correction only. */
export function isPrivateCoachCardSource(row: { userId: number; sourceType: string; sourceContextRef: string | null; sourceContentVersion: string | null; question: CoachCardContent & {
  createdById: number; origin: string; status: number; reviewStatus: string; sourceRef: string | null; contentHash: string | null
  reviewVersion: number; authoringState: string | null; chapterId: number | null; knowledgePointId: number | null; knowledgePoints: unknown[]
} }): boolean {
  const { question } = row
  return row.sourceType === sourceType && question.origin === sourceType && question.createdById === row.userId
    && question.status === 0 && question.reviewStatus === 'pending_review' && question.reviewVersion === 0 && question.type === 'single_choice'
    && question.authoringState === null && question.chapterId === null && question.knowledgePointId === null && question.knowledgePoints.length === 0
    && question.sourceRef !== null && new RegExp(`^coach-card:${row.userId}:[1-9]\\d*$`).test(question.sourceRef)
    && row.sourceContextRef === question.sourceRef && row.sourceContentVersion === question.contentHash
    && question.contentHash === contentHash(question.sourceRef, question)
}

export function createPrismaCoachCardWrongQuestionOwner(): CoachCardWrongQuestionOwner {
  return { async record(input, transaction) {
    const tx = transaction as Prisma.TransactionClient
    const { userId, sessionId, sourceMessageId, sourceMessageDigest, answerMessageId, answerMessageDigest, stem, options, selectedLabel, correctLabel, hint } = input
    if (!hint || selectedLabel === correctLabel || !options.some(option => option.label === selectedLabel)
      || !options.some(option => option.label === correctLabel)) {
      throw new LearningCoreError('invalid_command', '题卡没有得到可靠判错结果')
    }
    const scope = { sessionId, session: { userId, status: 1 } }
    const source = await tx.chatMessage.findFirst({ where: { ...scope, id: sourceMessageId, role: 'assistant' }, select: { sequence: true, contentType: true, content: true } })
    const answer = source && !source.contentType?.startsWith('process_')
      && createHash('sha256').update(source.content).digest('hex') === sourceMessageDigest && await tx.chatMessage.findFirst({
      where: { ...scope, id: answerMessageId, role: 'user', sequence: { gt: source.sequence } }, select: { createdAt: true, content: true },
    })
    if (!answer || createHash('sha256').update(answer.content).digest('hex') !== answerMessageDigest) {
      throw new LearningCoreError('invalid_command', '题卡或作答已失效')
    }

    const sourceRef = `coach-card:${userId}:${sourceMessageId}`
    // The bank has no uniqueness constraint; serialize creation for this learner.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`private-coach-cards:${userId}`}, 0))`
    const card = { type: 'single_choice', title: stem, correctAnswer: correctLabel, options }
    const questionHash = contentHash(sourceRef, card)
    let question = await tx.question.findFirst({ where: { createdById: userId, origin: sourceType, sourceRef }, select: { id: true, contentHash: true, status: true, reviewStatus: true } })
    if (!question) {
      const bank = await tx.questionBank.findFirst({ where: { createdById: userId, name: bankName, status: 0, courseId: null }, select: { id: true } })
        ?? await tx.questionBank.create({ data: { createdById: userId, name: bankName, status: 0 }, select: { id: true } })
      question = await tx.question.create({ data: {
        questionBankId: bank.id, createdById: userId, type: card.type, title: stem, correctAnswer: correctLabel, analysis: hint,
        origin: sourceType, sourceRef, sourceLabel: 'AI 教练', status: 0, reviewStatus: 'pending_review', contentHash: questionHash,
        content: { schemaVersion: 'private-coach-card.v1' },
        options: { create: options.map((option, sortOrder) => ({ ...option, sortOrder, isCorrect: option.label === correctLabel ? 1 : 0 })) },
      }, select: { id: true, contentHash: true, status: true, reviewStatus: true } })
    }
    if (question.contentHash !== questionHash || question.status !== 0 || question.reviewStatus !== 'pending_review') {
      throw new LearningCoreError('invalid_state', '原题卡依据已经变化')
    }

    const where = { userId_questionId: { userId, questionId: question.id } }
    const existing = await tx.wrongQuestion.findUnique({ where })
    const idempotencyKey = `coach-card-answer:${answerMessageId}`
    const inputHash = hash({ sourceRef, answerMessageId, questionHash, selectedLabel })
    if (existing) {
      const receipt = await tx.wrongQuestionLifecycleReceipt.findUnique({
        where: { wrongQuestionId_idempotencyKey: { wrongQuestionId: existing.id, idempotencyKey } },
      })
      if (receipt) {
        if (receipt.inputHash !== inputHash) throw new LearningCoreError('idempotency_conflict', '题卡作答已变化')
        return
      }
      if (existing.sourceType !== sourceType || existing.sourceContentVersion !== questionHash
        || existing.stateVersion === null || existing.errorOccurrenceCount === null) {
        throw new LearningCoreError('invalid_state', '原题卡错题记录已变化')
      }
    }
    const stateVersion = (existing?.stateVersion ?? 0) + 1
    const errorOccurrenceCount = (existing?.errorOccurrenceCount ?? 0) + 1
    const occurredAt = answer.createdAt
    let wrongId: number
    if (existing) {
      const update = await tx.wrongQuestion.updateMany({
        where: { id: existing.id, userId, stateVersion: existing.stateVersion },
        data: { sourceId: answerMessageId, sourceVersion: inputHash, stateVersion, errorOccurrenceCount, wrongCount: { increment: 1 },
          correctionStatus: 'pending', resolvedAt: null, isMastered: 0, masteredAt: null, lastOccurredAt: occurredAt, lastWrongAt: occurredAt,
          userAnswer: selectedLabel, correctAnswer: correctLabel, errorReasonDetail: hint },
      })
      if (update.count !== 1) throw new LearningCoreError('invalid_state', '错题状态已更新，请重试')
      wrongId = existing.id
    } else {
      const created = await tx.wrongQuestion.create({ data: {
        userId, questionId: question.id, sourceType, sourceId: answerMessageId, sourceContextRef: sourceRef, sourceContentVersion: questionHash,
        sourceVersion: inputHash, stateVersion, errorOccurrenceCount, correctionStatus: 'pending', lastOccurredAt: occurredAt, lastWrongAt: occurredAt,
        userAnswer: selectedLabel, correctAnswer: correctLabel, errorReasonDetail: hint,
      }, select: { id: true } })
      wrongId = created.id
    }
    await tx.wrongQuestionLifecycleReceipt.create({ data: {
      wrongQuestionId: wrongId, idempotencyKey, inputHash, resultStatus: 'pending',
      resultStateVersion: stateVersion, resultErrorOccurrenceCount: errorOccurrenceCount, resultLastOccurredAt: occurredAt,
      reviewRef: inputHash, createdAt: occurredAt,
    } })
    await tx.wrongQuestionBookRevision.upsert({ where: { userId }, create: { userId, revision: 1 }, update: { revision: { increment: 1 } } })
  } }
}
