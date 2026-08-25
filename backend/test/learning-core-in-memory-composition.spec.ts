import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { InMemoryIntervention } from '../src/learning-core/adapters/in-memory/in-memory-intervention'
import type { Intervention, LearningUnit } from '../src/learning-core/public/v1'

type FutureStudyModule = {
  learningUnit: LearningUnit
  intervention: Intervention
}

test('a future study Module runs one student-parent learning loop with only in-memory core adapters', async () => {
  const module = createFutureStudyModule()
  const context = {
    requestId: 'future-module:1',
    idempotencyKey: 'future-module:1',
    correlationId: 'learning-cycle:42',
    occurredAt: '2026-08-25T08:00:00.000Z',
  }

  const answer = await module.learningUnit.execute({
    type: 'ask',
    actor: { actorId: 'student:8', role: 'student' },
    context,
    conversationRef: 'student-v1:41',
    content: '代入消元法第一步怎么做？',
  })
  assert.equal(answer.answer.content, '先把一个未知数表示成另一个未知数的式子。')

  const today = await module.intervention.progress({
    view: 'learner_today_tasks',
    actor: { actorId: 'student:8', role: 'student' },
    context,
  })
  assert.equal(today.tasks[0].status, 'pending')

  const reminder = await module.intervention.dispatch({
    type: 'send_parent_support',
    actor: { actorId: 'parent:3', role: 'parent' },
    learnerRef: 'student:8',
    taskRef: 'daily-task:77',
    shortcut: 'start_now',
    context: { ...context, idempotencyKey: 'future-module:support' },
  })
  const reply = await module.intervention.dispatch({
    type: 'reply_parent_support',
    actor: { actorId: 'student:8', role: 'student' },
    supportRef: reminder.supportRef,
    reply: '马上开始',
    context: { ...context, idempotencyKey: 'future-module:reply' },
  })
  assert.equal(reply.status, 'replied')

  const completion = await module.intervention.dispatch({
    type: 'complete_task',
    actor: { actorId: 'student:8', role: 'student' },
    taskRef: 'daily-task:77',
    context: { ...context, idempotencyKey: 'future-module:complete' },
  })
  assert.deepEqual(completion.evidenceRefs, ['learning-evidence:1'])
})

test('the in-memory composition path does not import framework, persistence or network clients', () => {
  for (const file of [
    'src/learning-core/adapters/in-memory/in-memory-learning-unit.ts',
    'src/learning-core/adapters/in-memory/in-memory-intervention.ts',
  ]) {
    const source = readFileSync(join(process.cwd(), file), 'utf8')
    assert.doesNotMatch(source, /@nestjs|@prisma|axios|fetch\(/)
  }
})

function createFutureStudyModule(): FutureStudyModule {
  return {
    learningUnit: new InMemoryLearningUnit({
      content: '先把一个未知数表示成另一个未知数的式子。',
    }),
    intervention: new InMemoryIntervention([{
      taskRef: 'daily-task:77',
      learnerRef: 'student:8',
      taskType: 'practice',
      title: '完成代入消元法练习',
      scheduledFor: '2026-08-25T00:00:00.000Z',
    }], {
      guardianBindings: [{ parentRef: 'parent:3', learnerRef: 'student:8' }],
    }),
  }
}
