import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { PrismaLearningRoundContentSupply } from '../src/learning-core/content/implementation/learning-round-content'
import { PrismaTeachingLearningRoundGoalCatalog } from '../src/courses-admin/learning-round-goal-catalog'

test('LearningRound Content owner distinguishes a removed textbook from a revoked textbook access', async () => {
  let textbook: { id: number; isActive: number; version: string | null; parseStatus: number; embeddingStatus: number } | null = {
    id: 4, isActive: 1, version: 'v1', parseStatus: 1, embeddingStatus: 1,
  }
  let authorized = true
  const supply = new PrismaLearningRoundContentSupply({
    knowledgeBase: { findUnique: async () => textbook },
  } as any, {
    canAccess: async () => authorized,
  })
  const request = { requesterRef: 'student:8', contentRefs: ['knowledge-base:4'] }
  assert.equal((await supply.resolveGoalContent(request))[0].contentRef, 'knowledge-base:4')

  textbook = null
  await assert.rejects(
    () => supply.resolveGoalContent(request),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
  textbook = { id: 4, isActive: 1, version: 'v1', parseStatus: 1, embeddingStatus: 1 }
  authorized = false
  await assert.rejects(
    () => supply.resolveGoalContent(request),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
  )
})

test('the real Content owner revision changes for textbook version and processing status facts', async () => {
  let textbook = { id: 4, isActive: 1, version: 'v1', parseStatus: 1, embeddingStatus: 1 }
  const supply = new PrismaLearningRoundContentSupply({
    knowledgeBase: { findUnique: async () => textbook },
  } as any, { canAccess: async () => true })
  const request = { requesterRef: 'student:8', contentRefs: ['knowledge-base:4'] }
  const original = (await supply.resolveGoalContent(request))[0].revisionRef

  textbook = { ...textbook, version: 'v2' }
  assert.notEqual((await supply.resolveGoalContent(request))[0].revisionRef, original)
  textbook = { ...textbook, version: 'v1', parseStatus: 2 }
  assert.notEqual((await supply.resolveGoalContent(request))[0].revisionRef, original)
  textbook = { ...textbook, parseStatus: 1, embeddingStatus: 2 }
  assert.notEqual((await supply.resolveGoalContent(request))[0].revisionRef, original)
})

test('Teaching catalog revisions invalidate formal membership changes but not a display-only knowledge-point rename', async () => {
  let points: Array<{ id: number; chapterId: number; parentId: number | null; name: string; sortOrder: number }> = [
    { id: 7, chapterId: 21, parentId: null, name: '分数表示的意义', sortOrder: 1 },
    { id: 8, chapterId: 21, parentId: null, name: '分子与分母', sortOrder: 2 },
  ]
  const catalog = new PrismaTeachingLearningRoundGoalCatalog({
    knowledgePoint: { findMany: async () => points },
  } as any)
  const request = { lessonRef: 'lesson:21', contentRefs: ['knowledge-base:4'] }
  const original = await catalog.listLessonKnowledgePoints(request)
  const originalPoint = original.candidates.find(item => item.knowledgePointRef === 'knowledge-point:7')
  assert.ok(originalPoint)

  points = [
    { id: 7, chapterId: 21, parentId: null, name: '分数概念（更新文案）', sortOrder: 1 },
    { id: 8, chapterId: 21, parentId: null, name: '分子与分母', sortOrder: 2 },
  ]
  const renamed = await catalog.listLessonKnowledgePoints(request)
  assert.equal(renamed.membershipRevision, original.membershipRevision)
  assert.equal(renamed.candidates.find(item => item.knowledgePointRef === 'knowledge-point:7')?.revision, originalPoint.revision)

  points = [{ id: 8, chapterId: 21, parentId: 70, name: '分数概念（已合并）', sortOrder: 1 }]
  const merged = await catalog.listLessonKnowledgePoints(request)
  assert.notEqual(merged.membershipRevision, original.membershipRevision)
  assert.equal(merged.candidates.some(item => item.knowledgePointRef === 'knowledge-point:7'), false)
})

test('the real Teaching catalog changes the selected candidate revision for its own structural fact', async () => {
  let points = [
    { id: 7, chapterId: 21, parentId: null, name: '分数表示的意义', sortOrder: 1 },
    { id: 8, chapterId: 21, parentId: null, name: '分子与分母', sortOrder: 2 },
  ]
  const catalog = new PrismaTeachingLearningRoundGoalCatalog({
    knowledgePoint: { findMany: async () => points },
  } as any)
  const request = { lessonRef: 'lesson:21', contentRefs: ['knowledge-base:4'] }
  const original = await catalog.listLessonKnowledgePoints(request)
  const originalSelected = original.candidates.find(item => item.knowledgePointRef === 'knowledge-point:7')!

  points = [
    { id: 7, chapterId: 21, parentId: null, name: '分数表示的意义', sortOrder: 3 },
    { id: 8, chapterId: 21, parentId: null, name: '分子与分母', sortOrder: 2 },
  ]
  const structuralChange = await catalog.listLessonKnowledgePoints(request)
  assert.notEqual(
    structuralChange.candidates.find(item => item.knowledgePointRef === 'knowledge-point:7')?.revision,
    originalSelected.revision,
  )
})
