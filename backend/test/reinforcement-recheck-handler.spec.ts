import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReinforcementCycleHandler } from '../src/learning-core/implementation/reinforcement-cycle-handler'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'

test('task-bound recheck restores the hidden owner identity before grading the last three', async () => {
  const calls: any[] = []
  const handler = new ReinforcementCycleHandler(
    { select: async () => ({ status: 'ready', selectionRef: `question-selection:${'a'.repeat(40)}`, policyVersion: 'reviewed-question-selection.v1', items: Array.from({ length: 8 }, (_, index) => ({ questionRef: `question:${index + 1}`, snapshotRef: `question-snapshot:${index + 1}:1`, snapshotHash: 'a'.repeat(64), chapterRef: 'chapter:4', primaryKnowledgePointRef: 'knowledge-point:5', sourceLabel: 'reviewed', type: 'choice', difficulty: 2, stem: `q${index + 1}`, options: [] })) }) } as any,
    { grade: async ({ responses }: any) => responses.map((item: any) => ({ questionRef: item.questionRef, correct: item.questionRef !== 'question:8' })) } as any,
    { record: async () => ({ results: [{ status: 'recorded', evidenceRef: 'learning-evidence:23' }] }) } as any,
    { dispatch: async (command: any) => { calls.push(command); return { taskRef: command.taskRef } } } as any,
    { recover: async () => ({ taskRef: 'daily-task:72', practiceTaskRef: 'daily-task:71', retestTaskRef: 'daily-task:72', selectionRef: `question-selection:${'a'.repeat(40)}`, selectionBusinessKey: 'plan-item:7', lessonRef: 'lesson:3', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5', sourceRevision: `targeted-practice.v1:${'a'.repeat(64)}`, stage: 'last_three', scheduleEvidenceRef: 'learning-evidence:22', items: [] }) },
  )
  const result = await handler.submitTaskBound({ type: 'submit_task_bound_targeted_practice', actor: { actorId: 'student:8', role: 'student' }, context: { requestId: 'r', correlationId: 'c', idempotencyKey: 'k', occurredAt: '2026-09-04T12:00:00.000Z' }, taskRef: 'daily-task:72', responses: ['question:6', 'question:7', 'question:8'].map(questionRef => ({ questionRef, answer: 'A' })) })
  assert.equal(result.correct, 2)
  assert.deepEqual(calls.filter(command => command.type === 'complete_task').map(command => command.taskRef), ['daily-task:72', 'daily-task:71'])
  assert.equal(calls[0].context.causationId, 'learning-evidence:23')
})

test('task-bound recovery resumes scheduling and completion without client supplied owner fields', async () => {
  const calls: any[] = []
  const recovered: any[] = [
    { taskRef: 'daily-task:71', practiceTaskRef: 'daily-task:71', selectionRef: `question-selection:${'a'.repeat(40)}`, lessonRef: 'lesson:3', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5', selectionBusinessKey: 'plan-item:7', sourceRevision: `targeted-practice.v1:${'b'.repeat(64)}`, stage: 'awaiting_recheck', practiceEvidenceRef: 'learning-evidence:21', items: [] },
    { taskRef: 'daily-task:72', practiceTaskRef: 'daily-task:71', retestTaskRef: 'daily-task:72', selectionRef: `question-selection:${'a'.repeat(40)}`, lessonRef: 'lesson:3', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:5', selectionBusinessKey: 'plan-item:7', sourceRevision: `targeted-practice.v1:${'c'.repeat(64)}`, stage: 'completion_recovery', recheckEvidenceRef: 'learning-evidence:23', recheckCorrect: 3, items: [] },
  ]
  const handler = new ReinforcementCycleHandler({ select: async () => { throw new Error('unused') } } as any, { grade: async () => { throw new Error('unused') } } as any, { record: async () => { throw new Error('unused') } } as any, {
    dispatch: async (command: any) => { calls.push(command); return command.type === 'schedule_reinforcement_retest' ? { taskRef: 'daily-task:72', earliestAt: '2026-09-03T00:00:00.000Z', latestAt: '2026-09-07T23:59:59.999Z' } : { taskRef: command.taskRef } },
  } as any, { recover: async () => recovered.shift() })
  const command: any = { type: 'submit_task_bound_targeted_practice', actor: { actorId: 'student:8', role: 'student' }, context: { requestId: 'r', correlationId: 'c', idempotencyKey: 'k', occurredAt: '2026-09-04T12:00:00.000Z' }, taskRef: 'daily-task:71', responses: [] }
  const scheduled = await handler.submitTaskBound(command)
  assert.equal(scheduled.retestTaskRef, 'daily-task:72')
  const completed = await handler.submitTaskBound({ ...command, taskRef: 'daily-task:72', context: { ...command.context, idempotencyKey: 'k2' } })
  assert.equal((completed as any).state, 'awaiting_teachback')
  assert.deepEqual(calls.map(call => call.type), ['schedule_reinforcement_retest', 'complete_task', 'complete_task'])
  assert.equal(calls[0].context.causationId, 'learning-evidence:21')
  assert.equal(calls[1].context.causationId, 'learning-evidence:23')
})

test('LearningUnit.read keeps the task-bound query narrow at the public seam', async () => {
  const query: any = { view: 'task_bound_targeted_practice', actor: { actorId: 'student:8', role: 'student' }, context: { requestId: 'r', correlationId: 'c', occurredAt: '2026-09-04T12:00:00.000Z' }, taskRef: 'daily-task:72' }
  const expected: any = { view: 'task_bound_targeted_practice', taskRef: 'daily-task:72', selectionRef: `question-selection:${'a'.repeat(40)}`, sourceRevision: `targeted-practice.v1:${'a'.repeat(64)}`, stage: 'last_three', questions: [] }
  const unit = new InMemoryLearningUnit({ content: 'unused' }, { reinforcementCycle: { start: async () => { throw new Error('unused') }, submit: async () => { throw new Error('unused') }, recheck: async () => { throw new Error('unused') }, read: async received => { assert.deepEqual(received, query); return expected }, submitTaskBound: async () => { throw new Error('unused') } } })
  assert.deepEqual(await unit.read(query), expected)
})
