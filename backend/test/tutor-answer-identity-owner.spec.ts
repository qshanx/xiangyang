import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaTutorAnswerIdentityOwner } from '../src/learning-core/adapters/prisma-tutor-answer-identity-owner'
import {
  TutorAnswerIdentityOwner,
  type TrustedTutorAnswerIdentityEnsureCommand,
} from '../src/learning-core/implementation/tutor-answer-identity-owner'
import { TutorAnswerIdentityTransactionParticipant } from '../src/learning-core/implementation/tutor-answer-identity-transaction-participant'

const trace = { requestId: 'request-1', correlationId: 'correlation-1' }
const command = (overrides: Partial<TrustedTutorAnswerIdentityEnsureCommand> = {}): TrustedTutorAnswerIdentityEnsureCommand => ({
  learnerRef: 'student:1',
  sessionRef: 'student-v1:11',
  messageRef: 'student-v1-message:101',
  occurredAt: '2026-08-30T00:00:00.000Z',
  trace,
  ...overrides,
})

test('trusted V1 identity ensure revalidates provenance and replays one stable answer ref', async () => {
  const owner = new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(new FakePrisma() as never))

  const first = await owner.ensureV1(command())
  const replay = await owner.ensureV1(command({ trace: { requestId: 'request-2', correlationId: 'correlation-2' } }))
  const v2 = await owner.ensureV2(command({ sessionRef: 'student-v2:21', messageRef: 'student-v2-message:201' }))

  assert.deepEqual(first, { answerRef: 'tutor-answer:11111111-1111-4111-8111-111111111111', identityVersion: 1 })
  assert.deepEqual(replay, first)
  assert.deepEqual(v2, { answerRef: 'tutor-answer:22222222-2222-4222-8222-222222222222', identityVersion: 1 })
})

test('canonical answer ref resolves to the same owned V2 assistant message', async () => {
  const owner = new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(new FakePrisma() as never))
  const ensured = await owner.ensureV2(command({ sessionRef: 'student-v2:21', messageRef: 'student-v2-message:201' }))

  const resolved = await owner.resolve({ learnerRef: 'student:1', answerRef: ensured.answerRef })

  assert.deepEqual(resolved, {
    identityId: 201, publicId: '22222222-2222-4222-8222-222222222222', learnerId: 1,
    origin: 'v2', sessionId: 21, messageId: 201, identityVersion: 1,
  })
})

test('cross-learner canonical answer resolution is indistinguishable from a missing answer', async () => {
  const owner = new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(new FakePrisma() as never))
  const ensured = await owner.ensureV2(command({ sessionRef: 'student-v2:21', messageRef: 'student-v2-message:201' }))

  await assert.rejects(
    owner.resolve({ learnerRef: 'student:2', answerRef: ensured.answerRef }),
    (error: unknown) => (error as { code?: unknown }).code === 'not_found',
  )
})

test('deleted V1 answer identity cannot resolve, and deleted V2 identity cannot enter its compatibility path', async () => {
  const prisma = new FakePrisma()
  const owner = new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(prisma as never))
  const v1 = await owner.ensureV1(command())
  const v1Identity = prisma.identities.get(101)!
  v1Identity.availability = 'deleted'
  v1Identity.deletedAt = new Date('2026-08-31T00:00:00.000Z')

  await assert.rejects(owner.resolve({ learnerRef: 'student:1', answerRef: v1.answerRef }), { code: 'not_found' })

  const ensured = await owner.ensureV2(command({ sessionRef: 'student-v2:21', messageRef: 'student-v2-message:201' }))
  const identity = prisma.identities.get(201)!
  identity.availability = 'deleted'
  identity.deletedAt = new Date('2026-08-31T00:00:00.000Z')

  await assert.rejects(owner.resolve({ learnerRef: 'student:1', answerRef: ensured.answerRef }), { code: 'not_found' })
  await assert.rejects(owner.findV2({ learnerRef: 'student:1', messageRef: 'student-v2-message:201' }), { code: 'not_found' })
})

test('write participant creates a V1 identity through the caller transaction', async () => {
  let createArgs: any = null
  const participant = new TutorAnswerIdentityTransactionParticipant()

  const outcome = await participant.recordV1({
    tutorAnswerIdentity: {
      create: async (args: any) => {
        createArgs = args
        return { publicId: '11111111-1111-4111-8111-111111111111', identityVersion: 1 }
      },
    },
  }, { learnerId: 1, sessionId: 11, messageId: 101 })

  assert.deepEqual(createArgs.data, { learnerId: 1, v1SessionId: 11, v1MessageId: 101 })
  assert.deepEqual(outcome, { answerRef: 'tutor-answer:11111111-1111-4111-8111-111111111111', identityVersion: 1 })
})

test('trusted identity ensure fails closed for learner, session, and assistant-role drift', async () => {
  const prisma = new FakePrisma()
  const owner = new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(prisma as never))

  await assert.rejects(owner.ensureV1(command({ learnerRef: 'student:2' })), { code: 'invalid_state' })
  await assert.rejects(owner.ensureV1(command({ sessionRef: 'student-v1:12' })), { code: 'invalid_state' })
  prisma.messages.set(101, { id: 101, sessionId: 11, role: 'user' })
  await assert.rejects(owner.ensureV1(command()), { code: 'invalid_state' })
})

test('P2002 winner replay uses a fresh transaction because the failed transaction cannot read', async () => {
  const prisma = new P2002AbortsTransactionPrisma()
  const owner = new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(prisma as never))

  const result = await owner.ensureV1(command())

  assert.deepEqual(result, { answerRef: 'tutor-answer:11111111-1111-4111-8111-111111111111', identityVersion: 1 })
  assert.equal(prisma.transactionCount, 2)
  assert.equal(prisma.v1ProvenanceReads, 4)
})

class FakePrisma {
  readonly sessions = new Map([[11, { id: 11, userId: 1 }], [12, { id: 12, userId: 2 }]])
  readonly messages = new Map([[101, { id: 101, sessionId: 11, role: 'assistant' }]])
  readonly sessionsV2 = new Map([[21, { id: 21, userId: 1 }]])
  readonly messagesV2 = new Map([[201, { id: 201, sessionId: 21, role: 'assistant' }]])
  readonly identities = new Map<number, IdentityRow>()
  transactionCount = 0
  v1ProvenanceReads = 0

  readonly chatSession = { findUnique: async ({ where }: any) => { this.v1ProvenanceReads += 1; return this.sessions.get(where.id) ?? null } }
  readonly chatMessage = { findUnique: async ({ where }: any) => { this.v1ProvenanceReads += 1; return this.messages.get(where.id) ?? null } }
  readonly chatSessionV2 = { findUnique: async ({ where }: any) => this.sessionsV2.get(where.id) ?? null }
  readonly chatMessageV2 = { findUnique: async ({ where }: any) => this.messagesV2.get(where.id) ?? null }
  readonly tutorAnswerIdentity = {
    findUnique: async ({ where }: any) => {
      if (where.publicId) return [...this.identities.values()].find(row => row.publicId === where.publicId) ?? null
      return this.identities.get(where.v1MessageId ?? where.v2MessageId) ?? null
    },
    create: async ({ data }: any) => {
      const messageId = data.v1MessageId ?? data.v2MessageId
      if (this.identities.has(messageId)) throw Object.assign(new Error('unique'), { code: 'P2002' })
      const row: IdentityRow = {
        id: messageId,
        publicId: messageId === 101 ? '11111111-1111-4111-8111-111111111111' : '22222222-2222-4222-8222-222222222222', learnerId: data.learnerId,
        v1SessionId: data.v1SessionId ?? null, v1MessageId: data.v1MessageId ?? null,
        v2SessionId: data.v2SessionId ?? null, v2MessageId: data.v2MessageId ?? null, identityVersion: 1,
        availability: 'active', deletedAt: null,
      }
      this.identities.set(messageId, row)
      return row
    },
  }

  async $transaction<T>(work: (tx: this) => Promise<T>): Promise<T> { this.transactionCount += 1; return work(this) }
}

class P2002AbortsTransactionPrisma extends FakePrisma {
  override async $transaction<T>(work: (tx: this) => Promise<T>): Promise<T> {
    this.transactionCount += 1
    if (this.transactionCount !== 1) return work(this)
    let aborted = false
    const tx = {
      chatSession: this.chatSession,
      chatMessage: this.chatMessage,
      chatSessionV2: this.chatSessionV2,
      chatMessageV2: this.chatMessageV2,
      tutorAnswerIdentity: {
        findUnique: async ({ where }: any) => {
          if (aborted) throw new Error('transaction_aborted')
          return this.identities.get(where.v1MessageId ?? where.v2MessageId) ?? null
        },
        create: async (args: any) => {
          await this.tutorAnswerIdentity.create(args)
          aborted = true
          throw Object.assign(new Error('unique'), { code: 'P2002' })
        },
      },
    }
    return work(tx as unknown as this)
  }
}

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
