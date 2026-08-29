import { ConflictException } from '@nestjs/common'

export const LEARNING_ROUND_STREAM_PARTICIPANT = Symbol('LEARNING_ROUND_STREAM_PARTICIPANT')

type Transaction = {
  learningRoundStreamAttempt: {
    updateMany(args: unknown): Promise<{ count: number }>
    findFirst(args: unknown): Promise<{ id: number } | null>
  }
}

export interface LearningRoundStreamParticipant {
  invalidateConversation(transaction: Transaction, input: { conversationRef: string; chatSessionId: number }): Promise<void>
  assertClearAllSupported(transaction: Transaction, input: { chatSessionIds: number[] }): Promise<void>
}

/**
 * Private deletion participant. It always fences attempts before journal rows;
 * session owners invoke it inside their own Prisma transaction.
 */
export class PrismaLearningRoundStreamParticipant implements LearningRoundStreamParticipant {
  async invalidateConversation(transaction: Transaction, input: { conversationRef: string; chatSessionId: number }): Promise<void> {
    await transaction.learningRoundStreamAttempt.updateMany({
      where: { chatSessionId: input.chatSessionId, conversationRef: input.conversationRef, replayStatus: 'replayable', state: 'claimed' },
      data: { replayStatus: 'invalidated', state: 'failed' },
    })
    await transaction.learningRoundStreamAttempt.updateMany({
      where: { chatSessionId: input.chatSessionId, conversationRef: input.conversationRef, replayStatus: 'replayable' },
      data: { replayStatus: 'invalidated' },
    })
  }

  async assertClearAllSupported(transaction: Transaction, input: { chatSessionIds: number[] }): Promise<void> {
    if (!input.chatSessionIds.length) return
    const bound = await transaction.learningRoundStreamAttempt.findFirst({
      where: { chatSessionId: { in: input.chatSessionIds } }, select: { id: true },
    })
    if (bound) {
      throw new ConflictException({
        code: 'ROUND_STREAM_HARD_DELETE_NOT_AVAILABLE',
        message: '包含学习教练流记录的会话暂不支持清空',
      })
    }
  }
}
import { ConflictException } from '@nestjs/common'
