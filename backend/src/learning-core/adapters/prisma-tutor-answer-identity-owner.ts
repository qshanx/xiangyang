import { LearningCoreError } from '../public/v1/errors'
import type {
  TutorAnswerIdentityEnsureInput,
  TutorAnswerIdentityEnsureResult,
  TutorAnswerIdentityResolveInput,
  TutorAnswerIdentityResolveResult,
  TutorAnswerIdentityStore,
} from '../implementation/tutor-answer-identity-owner'

type IdentityRow = {
  id: number
  publicId: string
  learnerId: number
  v1SessionId: number | null
  v1MessageId: number | null
  v2SessionId: number | null
  v2MessageId: number | null
  availability: string
  identityVersion: number
  deletedAt: Date | null
}

type TransactionStore = {
  chatSession: { findUnique(args: unknown): Promise<{ id: number; userId: number } | null> }
  chatMessage: { findUnique(args: unknown): Promise<{ id: number; sessionId: number; role: string } | null> }
  chatSessionV2: { findUnique(args: unknown): Promise<{ id: number; userId: number } | null> }
  chatMessageV2: { findUnique(args: unknown): Promise<{ id: number; sessionId: number; role: string } | null> }
  tutorAnswerIdentity: {
    findUnique(args: unknown): Promise<IdentityRow | null>
    create(args: unknown): Promise<IdentityRow>
  }
}

type PrismaStore = TransactionStore & {
  $transaction<T>(work: (tx: TransactionStore) => Promise<T>): Promise<T>
}

/** Prisma persistence boundary for the LearningUnit-private answer identity owner. */
export class PrismaTutorAnswerIdentityOwner implements TutorAnswerIdentityStore {
  constructor(private readonly prisma: PrismaStore) {}

  async ensure(input: TutorAnswerIdentityEnsureInput): Promise<TutorAnswerIdentityEnsureResult> {
    try {
      return await this.prisma.$transaction(tx => this.ensureInTransaction(tx, input))
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      if ((error as { code?: unknown })?.code === 'P2002') {
        return this.recoverConcurrentWinner(input)
      }
      throw new LearningCoreError('dependency_unavailable', 'AI 回答身份暂时不可用')
    }
  }

  async resolve(input: TutorAnswerIdentityResolveInput): Promise<TutorAnswerIdentityResolveResult | null> {
    try {
      return await this.prisma.$transaction(async tx => {
        const row = await tx.tutorAnswerIdentity.findUnique({
          where: { publicId: input.publicId },
          select: identitySelect,
        })
        if (!this.isAvailable(row)) return null
        const provenance = this.readProvenance(row)
        if (!provenance) return null
        if (row.learnerId !== input.learnerId) return null
        const resolved = {
          origin: provenance.origin,
          learnerId: row.learnerId,
          sessionId: provenance.sessionId,
          messageId: provenance.messageId,
          occurredAt: new Date().toISOString(),
          trace: { requestId: 'tutor-answer-resolve', correlationId: 'tutor-answer-resolve' },
        } as TutorAnswerIdentityEnsureInput
        await this.verifyProvenance(tx, resolved)
        return this.requireMatching(row, resolved)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', 'AI 回答身份暂时不可用')
    }
  }

  async findV2(input: { learnerId: number; messageId: number }): Promise<TutorAnswerIdentityResolveResult | null> {
    try {
      return await this.prisma.$transaction(async tx => {
        const row = await tx.tutorAnswerIdentity.findUnique({
          where: { v2MessageId: input.messageId },
          select: identitySelect,
        })
        if (!this.isAvailable(row) || row.learnerId !== input.learnerId) return null
        const provenance = this.readProvenance(row)
        if (!provenance || provenance.origin !== 'v2' || provenance.messageId !== input.messageId) return null
        const resolved = {
          origin: 'v2' as const,
          learnerId: row.learnerId,
          sessionId: provenance.sessionId,
          messageId: provenance.messageId,
          occurredAt: new Date().toISOString(),
          trace: { requestId: 'tutor-answer-find-v2', correlationId: 'tutor-answer-find-v2' },
        }
        await this.verifyProvenance(tx, resolved)
        return this.requireMatching(row, resolved)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', 'AI 回答身份暂时不可用')
    }
  }

  private async ensureInTransaction(tx: TransactionStore, input: TutorAnswerIdentityEnsureInput): Promise<TutorAnswerIdentityEnsureResult> {
    await this.verifyProvenance(tx, input)
    const existing = await this.findByOrigin(tx, input)
    if (existing) return this.requireMatching(existing, input)

    const created = await tx.tutorAnswerIdentity.create({
      data: input.origin === 'v1'
        ? { learnerId: input.learnerId, v1SessionId: input.sessionId, v1MessageId: input.messageId }
        : { learnerId: input.learnerId, v2SessionId: input.sessionId, v2MessageId: input.messageId },
      select: identitySelect,
    })
    return this.requireMatching(created, input)
  }

  /** A PostgreSQL unique violation aborts the transaction; replay must use a fresh one. */
  private async recoverConcurrentWinner(input: TutorAnswerIdentityEnsureInput): Promise<TutorAnswerIdentityEnsureResult> {
    try {
      return await this.prisma.$transaction(async tx => {
        await this.verifyProvenance(tx, input)
        const winner = await this.findByOrigin(tx, input)
        if (!winner) throw new LearningCoreError('dependency_unavailable', 'AI 回答身份重放不可用')
        return this.requireMatching(winner, input)
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', 'AI 回答身份暂时不可用')
    }
  }

  private async verifyProvenance(tx: TransactionStore, input: TutorAnswerIdentityEnsureInput): Promise<void> {
    const [session, message] = input.origin === 'v1'
      ? await Promise.all([
        tx.chatSession.findUnique({ where: { id: input.sessionId }, select: { id: true, userId: true } }),
        tx.chatMessage.findUnique({ where: { id: input.messageId }, select: { id: true, sessionId: true, role: true } }),
      ])
      : await Promise.all([
        tx.chatSessionV2.findUnique({ where: { id: input.sessionId }, select: { id: true, userId: true } }),
        tx.chatMessageV2.findUnique({ where: { id: input.messageId }, select: { id: true, sessionId: true, role: true } }),
      ])
    if (!session || !message) throw new LearningCoreError('not_found', 'AI 回答不存在')
    if (session.userId !== input.learnerId || message.sessionId !== input.sessionId || message.role !== 'assistant') {
      throw new LearningCoreError('invalid_state', 'AI 回答身份来源冲突')
    }
  }

  private findByOrigin(tx: TransactionStore, input: TutorAnswerIdentityEnsureInput) {
    return tx.tutorAnswerIdentity.findUnique({
      where: input.origin === 'v1' ? { v1MessageId: input.messageId } : { v2MessageId: input.messageId },
      select: identitySelect,
    })
  }

  private requireMatching(row: IdentityRow, input: TutorAnswerIdentityEnsureInput): TutorAnswerIdentityEnsureResult {
    const matches = row.learnerId === input.learnerId
      && (input.origin === 'v1'
        ? row.v1SessionId === input.sessionId && row.v1MessageId === input.messageId && row.v2SessionId === null && row.v2MessageId === null
        : row.v2SessionId === input.sessionId && row.v2MessageId === input.messageId && row.v1SessionId === null && row.v1MessageId === null)
    if (!matches || !this.isAvailable(row) || !Number.isSafeInteger(row.identityVersion) || row.identityVersion < 1) {
      throw new LearningCoreError('invalid_state', 'AI 回答身份来源冲突')
    }
    return {
      identityId: row.id,
      publicId: row.publicId,
      learnerId: row.learnerId,
      origin: input.origin,
      sessionId: input.sessionId,
      messageId: input.messageId,
      identityVersion: row.identityVersion,
    }
  }

  private readProvenance(row: IdentityRow): { origin: TutorAnswerIdentityEnsureInput['origin']; sessionId: number; messageId: number } | null {
    if (row.v1SessionId !== null && row.v1MessageId !== null && row.v2SessionId === null && row.v2MessageId === null) {
      return { origin: 'v1', sessionId: row.v1SessionId, messageId: row.v1MessageId }
    }
    if (row.v2SessionId !== null && row.v2MessageId !== null && row.v1SessionId === null && row.v1MessageId === null) {
      return { origin: 'v2', sessionId: row.v2SessionId, messageId: row.v2MessageId }
    }
    return null
  }

  private isAvailable(row: IdentityRow | null): row is IdentityRow {
    return !!row && row.availability === 'active' && row.deletedAt === null
  }
}

const identitySelect = {
  id: true,
  publicId: true,
  learnerId: true,
  v1SessionId: true,
  v1MessageId: true,
  v2SessionId: true,
  v2MessageId: true,
  availability: true,
  identityVersion: true,
  deletedAt: true,
}
