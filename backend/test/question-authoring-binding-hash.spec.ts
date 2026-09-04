import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaQuestionAuthoringDraftStore } from '../src/learning-core/content/adapters/prisma-question-authoring-draft-store'

test('binding a reviewed question rehashes its now-persisted lesson and knowledge point', async () => {
  let update: any
  const current = {
    id: 19, questionBankId: 11, createdById: 7,
    type: 'fill_blank', title: '填空题', correctAnswer: '3', analysis: '先提出公因式。', difficulty: 1,
    content: {}, chapterId: null, knowledgePointId: null, origin: 'manual', sourceLabel: '本地复核题',
    reviewStatus: 'approved', reviewVersion: 1, contentHash: 'a'.repeat(64), authoringState: 'published_unbound', contentVersion: 1, placementVersion: 0, status: 1,
    options: [], knowledgePoints: [],
  }
  const store = new PrismaQuestionAuthoringDraftStore({
    $transaction: async work => work({
      $queryRawUnsafe: async () => [],
      questionBank: { findUnique: async () => ({ id: 11, courseId: 3 }) },
      question: {
        findUnique: async () => current,
        updateMany: async (args: any) => { update = args; return { count: 1 } },
      },
      questionAuthoringDraftReceipt: { findUnique: async () => null, create: async () => ({}) },
      questionKnowledgePoint: { create: async () => ({}) },
      auditLog: { create: async () => ({}) },
    } as any),
  } as any, { authorizePlacementScopeInTransaction: async (_tx: unknown, command: any) => ({
    teacherRef: command.actor.actorId,
    classRef: command.classRef,
    bindingRef: command.bindingRef,
    courseRef: command.courseRef,
    lessonRef: command.lessonRef,
    primaryKnowledgePointRef: command.primaryKnowledgePointRef,
  }) } as any)

  await store.bindPublished({ command: {
    actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3',
    lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13', questionRef: 'question:19', expectedPlacementVersion: 0,
    context: { idempotencyKey: 'bind-rehash-19', requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-31T00:00:00.000Z' },
  } })

  assert.equal(update.data.contentHash, 'f311d77383c640ca201796b55458159645583a8be683dcb8019d42e3273bd198')
})
