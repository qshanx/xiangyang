import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ReinforcementCycleHandler } from '../src/learning-core/implementation/reinforcement-cycle-handler'

test('eight reviewed questions freeze; only the first five are exposed and submitted', async () => {
  const selections: any[] = []
  const evidence: any[] = []
  const commands: any[] = []
  const intervention: any = { dispatch: async (command: any) => { commands.push(command); return command.type === 'schedule_reinforcement_practice'
    ? { taskRef: 'daily-task:71', replayed: false }
    : { taskRef: 'daily-task:72', replayed: false, earliestAt: '2026-09-03T00:00:00.000Z', latestAt: '2026-09-07T23:59:59.999Z' } } }
  const handler = new ReinforcementCycleHandler({ select: async (request: any) => {
    selections.push(request)
    return { status: 'ready', selectionRef: 'question-selection:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', policyVersion: 'reviewed-question-selection.v1', items: [1, 2, 3, 4, 5, 6, 7, 8].map(id => ({ questionRef: `question:${id}`, snapshotRef: `question-snapshot:${id}:1`, snapshotHash: 'a'.repeat(64), chapterRef: 'chapter:4', primaryKnowledgePointRef: 'knowledge-point:8', sourceLabel: 'reviewed', type: 'choice', difficulty: 2, stem: `q${id}`, options: [{ label: 'A', content: 'a' }, { label: 'B', content: 'b' }] })) }
  } } as any, { grade: async () => [1, 2, 3, 4, 5].map(id => ({ questionRef: `question:${id}`, correct: true, correctAnswer: 'A' })) } as any, { record: async (facts: any[]) => { evidence.push(...facts); return { results: [{ status: 'recorded', evidenceRef: 'learning-evidence:9' }] } } } as any, intervention)
  const base: any = { actor: { actorId: 'student:2', role: 'student' }, context: { requestId: 'r', idempotencyKey: 'k', correlationId: 'c', occurredAt: '2026-08-31T10:00:00.000Z' }, lessonRef: 'lesson:3', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:8', selectionBusinessKey: 'reinforcement:2:3:8' }
  const started = await handler.start(base)
  const completed = await handler.submit({ ...base, taskRef: started.taskRef, responses: [1, 2, 3, 4, 5].map(id => ({ questionRef: `question:${id}`, answer: 'A' })) })
  assert.equal(selections.every(item => item.count === 8 && item.purpose === 'targeted_practice'), true)
  assert.equal(started.questions.length, 5)
  assert.equal(started.replayed, false)
  assert.equal(commands.some(command => command.type === 'complete_task'), false)
  assert.equal(evidence[0].result.score, 100)
  assert.equal(completed.retestTaskRef, 'daily-task:72')
})

test('已有初始任务的 Intervention replay 会透传到五题周期投影', async () => {
  const handler = new ReinforcementCycleHandler({ select: async () => ({
    status: 'ready', selectionRef: 'question-selection:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', policyVersion: 'reviewed-question-selection.v1',
    items: [1, 2, 3, 4, 5, 6, 7, 8].map(id => ({ questionRef: `question:${id}`, snapshotRef: `question-snapshot:${id}:1`, snapshotHash: 'a'.repeat(64), chapterRef: 'chapter:4', primaryKnowledgePointRef: 'knowledge-point:8', sourceLabel: 'reviewed', type: 'choice', difficulty: 2, stem: `q${id}`, options: [] })),
  }) } as any, {} as any, {} as any, { dispatch: async () => ({ taskRef: 'daily-task:71', replayed: true }) } as any)
  const projection = await handler.start({ type: 'start_reinforcement_cycle', actor: { actorId: 'student:2', role: 'student' }, context: { requestId: 'r', idempotencyKey: 'k', correlationId: 'c', occurredAt: '2026-08-31T10:00:00.000Z' }, lessonRef: 'lesson:3', chapterRef: 'chapter:4', knowledgePointRef: 'knowledge-point:8', selectionBusinessKey: 'plan-item:7' })
  assert.equal(projection.replayed, true)
})
