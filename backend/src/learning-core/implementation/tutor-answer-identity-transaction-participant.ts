import { LearningCoreError } from '../public/v1/errors'

export const TUTOR_ANSWER_IDENTITY_TRANSACTION_PARTICIPANT = Symbol('TUTOR_ANSWER_IDENTITY_TRANSACTION_PARTICIPANT')

type TutorAnswerIdentityWriteTransaction = {
  tutorAnswerIdentity: {
    create(args: unknown): Promise<{ publicId: string; identityVersion: number }>
  }
}

type RecordedAssistantMessage = {
  learnerId: number
  sessionId: number
  messageId: number
}

/**
 * LearningUnit-private participant. Call it in the same Prisma transaction
 * that has just created an assistant message; it never opens a transaction.
 */
export class TutorAnswerIdentityTransactionParticipant {
  async recordV1(tx: TutorAnswerIdentityWriteTransaction, message: RecordedAssistantMessage): Promise<{ answerRef: string; identityVersion: number }> {
    return this.record(tx, 'v1', message)
  }

  async recordV2(tx: TutorAnswerIdentityWriteTransaction, message: RecordedAssistantMessage): Promise<{ answerRef: string; identityVersion: number }> {
    return this.record(tx, 'v2', message)
  }

  private async record(
    tx: TutorAnswerIdentityWriteTransaction,
    origin: 'v1' | 'v2',
    message: RecordedAssistantMessage,
  ): Promise<{ answerRef: string; identityVersion: number }> {
    if (!Number.isSafeInteger(message.learnerId) || message.learnerId < 1
      || !Number.isSafeInteger(message.sessionId) || message.sessionId < 1
      || !Number.isSafeInteger(message.messageId) || message.messageId < 1) {
      throw new LearningCoreError('invalid_state', 'AI 回答身份来源无效')
    }
    const identity = await tx.tutorAnswerIdentity.create({
      data: origin === 'v1'
        ? { learnerId: message.learnerId, v1SessionId: message.sessionId, v1MessageId: message.messageId }
        : { learnerId: message.learnerId, v2SessionId: message.sessionId, v2MessageId: message.messageId },
      select: { publicId: true, identityVersion: true },
    })
    if (!isUuid(identity.publicId) || !Number.isSafeInteger(identity.identityVersion) || identity.identityVersion < 1) {
      throw new LearningCoreError('dependency_unavailable', 'AI 回答身份状态不可用')
    }
    return { answerRef: `tutor-answer:${identity.publicId}`, identityVersion: identity.identityVersion }
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}
