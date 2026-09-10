import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaReinforcementCycleRecoverySource } from '../src/learning-core/adapters/prisma/prisma-reinforcement-cycle-recovery-source'
import { PrismaQuestionSelectionSnapshotReader } from '../src/learning-core/content/adapters/prisma-question-selection-snapshot-reader'
import { LearningCoreError } from '../src/learning-core/public/v1'

const actor = 'student:8'
const contextAt = '2026-09-04T12:00:00.000Z'
const items = Array.from({ length: 8 }, (_, index) => ({
  questionRef: `question:${index + 1}`, snapshotRef: `question-snapshot:${index + 1}:1`, snapshotHash: 'a'.repeat(64),
  chapterRef: 'chapter:4', primaryKnowledgePointRef: 'knowledge-point:5', sourceLabel: 'reviewed', type: 'choice', difficulty: 2 as const,
  stem: `q${index + 1}`, options: [{ label: 'A', content: 'a' }, { label: 'B', content: 'b' }],
}))

function record(type: string, sourceRef: string, overrides: Record<string, unknown> = {}) {
  return { evidenceRef: `learning-evidence:${type === 'reinforcement_practice_submitted' ? 21 : type === 'retest_scheduled' ? 22 : 23}`,
    behaviorType: type, source: { type: type === 'retest_scheduled' ? 'task' : 'reinforcement_cycle', ref: sourceRef },
    contentRefs: ['lesson:3'], knowledgePointRefs: ['knowledge-point:5'], correlationId: 'cycle', causationId: undefined,
    evidence: { refs: [] }, result: { status: 'completed', score: 100, correct: true }, ...overrides }
}

function fixture(options: { task?: any; siblings?: any[]; selection?: any; plan?: any; evidence?: any[]; snapshot?: any[] } = {}) {
  const practice = { id: 71, userId: 8, sourceType: 'reinforcement_practice', sourceId: 10, status: 'pending' }
  const retest = { id: 72, userId: 8, sourceType: 'reinforcement_retest', sourceId: 10, status: 'pending' }
  const task = Object.prototype.hasOwnProperty.call(options, 'task') ? options.task : practice
  const rows = options.siblings || (task?.id === 72 ? [practice, retest] : [practice])
  const selection = options.selection === undefined ? { id: 10, learnerId: 8, businessKey: 'plan-item:7', selectionRef: `question-selection:${'b'.repeat(40)}` } : options.selection
  const plan = options.plan === undefined ? { id: 7, materializedTaskId: 71, planVersion: { learnerId: 8, version: 3 }, action: { kind: 'commit_plan_item', target: { kind: 'reinforcement_practice', lessonRef: 'lesson:3', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5' } } } : options.plan
  const records = options.evidence || []
  const source = new PrismaReinforcementCycleRecoverySource({
    studyTasksDaily: {
      findFirst: async () => task,
      findMany: async () => rows,
    },
    questionSelectionDecision: { findFirst: async () => selection },
    learningPlanItem: { findUnique: async () => plan },
  } as any, {
    query: async (query: any) => ({ records: records.filter(row => row.behaviorType === query.behaviorTypes[0] && row.source.ref === query.sourceRef) }),
  } as any, {
    readForTeacherTask: async () => assert.fail('unexpected teacher task read'),
    read: async () => ({ policyVersion: 'reviewed-question-selection.v1' as const, items: options.snapshot || items }),
  })
  return { source, selection, practice, retest }
}

test('只凭学生和强化任务恢复首五题，安全投影不含答案或数据库 id', async () => {
  const { source, selection } = fixture()
  const restored = await source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt })
  assert.equal(restored.stage, 'first_five')
  assert.equal(restored.selectionRef, selection.selectionRef)
  assert.deepEqual(restored.items.slice(0, 5).map(item => item.questionRef), ['question:1', 'question:2', 'question:3', 'question:4', 'question:5'])
  assert.equal(JSON.stringify(restored.items).includes('correctAnswer'), false)
  assert.equal(JSON.stringify(restored.items).includes('analysis'), false)
  assert.equal(JSON.stringify(restored).includes('selectionId'), false)
})

test('首五题事实和 schedule 后，只凭复测任务恢复同一 selection 的后三题', async () => {
  const { practice, retest, selection } = fixture({ task: { id: 72, userId: 8, sourceType: 'reinforcement_retest', sourceId: 10, status: 'pending' } })
  const practiceEvidence = record('reinforcement_practice_submitted', 'daily-task:71', {
    evidence: { refs: [selection.selectionRef, ...items.slice(0, 5).map(item => item.questionRef)] },
  })
  const schedule = record('retest_scheduled', 'daily-task:72', {
    causationId: practiceEvidence.evidenceRef,
    evidence: { refs: [practiceEvidence.evidenceRef, selection.selectionRef, 'daily-task:71'] },
    result: { status: 'completed', earliestAt: '2026-09-03T00:00:00.000Z', latestAt: '2026-09-07T23:59:59.999Z' },
  })
  const { source } = fixture({ task: retest, siblings: [practice, retest], evidence: [practiceEvidence, schedule] })
  const restored = await source.recover({ learnerRef: actor, taskRef: 'daily-task:72', occurredAt: contextAt })
  assert.equal(restored.stage, 'last_three')
  assert.deepEqual(restored.items.slice(5).map(item => item.questionRef), ['question:6', 'question:7', 'question:8'])
})

test('恢复 revision 是稳定的不透明因果指纹，并随 selection 或阶段事实变化', async () => {
  const first = await fixture().source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt })
  const sameFacts = await fixture().source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt })
  const otherSelection = await fixture({ selection: { id: 10, learnerId: 8, businessKey: 'plan-item:7', selectionRef: `question-selection:${'c'.repeat(40)}` } }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt })
  assert.match(first.sourceRevision, /^targeted-practice\.v1:[a-f0-9]{64}$/)
  assert.equal(first.sourceRevision, sameFacts.sourceRevision)
  assert.notEqual(first.sourceRevision, otherSelection.sourceRevision)

  const practiceEvidence = record('reinforcement_practice_submitted', 'daily-task:71', { evidence: { refs: [first.selectionRef, ...items.slice(0, 5).map(item => item.questionRef)] } })
  const awaiting = await fixture({ evidence: [practiceEvidence] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt })
  assert.equal(awaiting.stage, 'awaiting_recheck')
  assert.notEqual(awaiting.sourceRevision, first.sourceRevision)
})

test('已有 recheck 在三至七天窗口内恢复 completion，窗口边界允许，过晚失败关闭', async () => {
  const { practice, retest, selection } = fixture({ task: { id: 72, userId: 8, sourceType: 'reinforcement_retest', sourceId: 10, status: 'pending' } })
  const practiceEvidence = record('reinforcement_practice_submitted', 'daily-task:71', { evidence: { refs: [selection.selectionRef, ...items.slice(0, 5).map(item => item.questionRef)] } })
  const schedule = record('retest_scheduled', 'daily-task:72', { causationId: practiceEvidence.evidenceRef, evidence: { refs: [practiceEvidence.evidenceRef, selection.selectionRef, 'daily-task:71'] }, result: { status: 'completed', earliestAt: '2026-09-03T00:00:00.000Z', latestAt: '2026-09-07T23:59:59.999Z' } })
  const recheck = record('reinforcement_recheck_submitted', 'daily-task:72', { causationId: schedule.evidenceRef, evidence: { refs: [selection.selectionRef, 'daily-task:71', ...items.slice(5).map(item => item.questionRef)] }, occurredAt: '2026-09-07T23:59:59.999Z', result: { status: 'completed', score: 67, correct: false } })
  const recovered = await fixture({ task: retest, siblings: [practice, retest], evidence: [practiceEvidence, schedule, recheck] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:72', occurredAt: contextAt })
  assert.equal(recovered.stage, 'completion_recovery')
  assert.equal(recovered.recheckCorrect, 2)

  const atEarliest = await fixture({ task: retest, siblings: [practice, retest], evidence: [practiceEvidence, schedule] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:72', occurredAt: '2026-09-03T00:00:00.000Z' })
  assert.equal(atEarliest.stage, 'last_three')
  await assert.rejects(fixture({ task: retest, siblings: [practice, retest], evidence: [practiceEvidence, schedule, { ...recheck, occurredAt: '2026-09-08T00:00:00.000Z' }] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:72', occurredAt: contextAt }), /第 3 至第 7 天/)
})

test('Content 私有 snapshot reader 严格解码，并且永不向恢复链交出 grades', async () => {
  const reader = new PrismaQuestionSelectionSnapshotReader({
    questionSelectionDecision: { findUnique: async () => ({ learnerId: 8, selectionRef: `question-selection:${'b'.repeat(40)}`, snapshot: {
      policyVersion: 'reviewed-question-selection.v1', items,
      grades: items.map(item => ({ questionRef: item.questionRef, answer: 'A' })),
    } }) },
  } as any)
  const safe = await reader.read({ learnerRef: actor, selectionRef: `question-selection:${'b'.repeat(40)}` })
  assert.equal(JSON.stringify(safe).includes('grades'), false)
  assert.equal(JSON.stringify(safe).includes('answer'), false)
  const corrupt = new PrismaQuestionSelectionSnapshotReader({
    questionSelectionDecision: { findUnique: async () => ({ learnerId: 8, selectionRef: `question-selection:${'b'.repeat(40)}`, snapshot: { policyVersion: 'reviewed-question-selection.v1', items, grades: [] } }) },
  } as any)
  await assert.rejects(corrupt.read({ learnerRef: actor, selectionRef: `question-selection:${'b'.repeat(40)}` }), /快照损坏/)
})

test('不完整 owner 链、越权 selection、错误 source 和未到窗口都失败关闭', async () => {
  await assert.rejects(fixture({ task: null as any }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt }), (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found')
  await assert.rejects(fixture({ task: { id: 71, userId: 8, sourceType: 'daily', sourceId: 10, status: 'pending' } }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt }), /恢复链不完整/)
  await assert.rejects(fixture({ selection: { id: 10, learnerId: 9, businessKey: 'plan-item:7', selectionRef: `question-selection:${'b'.repeat(40)}` } }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt }), /恢复链不完整/)
  await assert.rejects(fixture({ selection: { id: 10, learnerId: 8, businessKey: 'legacy:7', selectionRef: `question-selection:${'b'.repeat(40)}` } }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt }), /恢复链不完整/)
  await assert.rejects(fixture({ plan: { id: 7, materializedTaskId: 71, planVersion: { learnerId: 8, version: 3 }, action: { kind: 'commit_plan_item', target: { kind: 'course_lesson', lessonRef: 'lesson:3' } } } }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt }), /恢复链不完整/)
  await assert.rejects(fixture({ siblings: [{ id: 71, userId: 8, sourceType: 'reinforcement_practice', sourceId: 10, status: 'pending' }, { id: 73, userId: 8, sourceType: 'reinforcement_practice', sourceId: 10, status: 'pending' }] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt }), /恢复链不完整/)

  const { practice, retest, selection } = fixture({ task: { id: 72, userId: 8, sourceType: 'reinforcement_retest', sourceId: 10, status: 'pending' } })
  const practiceEvidence = record('reinforcement_practice_submitted', 'daily-task:71', { evidence: { refs: [selection.selectionRef, ...items.slice(0, 5).map(item => item.questionRef)] } })
  const schedule = record('retest_scheduled', 'daily-task:72', { causationId: practiceEvidence.evidenceRef, evidence: { refs: [practiceEvidence.evidenceRef, selection.selectionRef, 'daily-task:71'] }, result: { status: 'completed', earliestAt: '2026-09-08T00:00:00.000Z', latestAt: '2026-09-12T23:59:59.999Z' } })
  const tooEarly = fixture({ task: retest, siblings: [practice, retest], evidence: [practiceEvidence, schedule] })
  await assert.rejects(tooEarly.source.recover({ learnerRef: actor, taskRef: 'daily-task:72', occurredAt: contextAt }), /第 3 至第 7 天/)

  await assert.rejects(fixture({ evidence: [{ ...practiceEvidence, source: { type: 'task', ref: 'daily-task:71' } }] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:71', occurredAt: contextAt }), /恢复链不完整/)
  await assert.rejects(fixture({ task: retest, siblings: [practice, retest], evidence: [practiceEvidence, { ...schedule, source: { type: 'reinforcement_cycle', ref: 'daily-task:72' } }] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:72', occurredAt: contextAt }), /恢复链不完整/)
  const validRecheck = record('reinforcement_recheck_submitted', 'daily-task:72', { causationId: schedule.evidenceRef, evidence: { refs: [selection.selectionRef, 'daily-task:71', ...items.slice(5).map(item => item.questionRef)] }, occurredAt: '2026-09-04T12:00:00.000Z', result: { status: 'completed', score: 100, correct: true } })
  await assert.rejects(fixture({ task: retest, siblings: [practice, retest], evidence: [practiceEvidence, schedule, { ...validRecheck, source: { type: 'task', ref: 'daily-task:72' } }] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:72', occurredAt: contextAt }), /恢复链不完整/)
  await assert.rejects(fixture({ task: retest, siblings: [practice, retest], evidence: [practiceEvidence, schedule, { ...validRecheck, causationId: undefined }] }).source.recover({ learnerRef: actor, taskRef: 'daily-task:72', occurredAt: contextAt }), /恢复链不完整/)
})
