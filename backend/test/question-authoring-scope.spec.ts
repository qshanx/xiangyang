import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { QuestionAuthoringOwner } from '../src/learning-core/content/implementation/question-authoring-owner'

test('question authoring validates capability context before its private scope guard', async () => {
  let called = false
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeQuestionAuthoringScope: async () => { called = true; return { teacherRef: 'teacher:7', classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3', lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13' } },
  })
  await assert.rejects(() => owner.authorizePublish({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'bad', courseRef: 'course:3', lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13' }))
  assert.equal(called, false)
})

test('question authoring rejects a scope proof from another class or binding', async () => {
  const command = { actor: { actorId: 'teacher:7' as const, role: 'teacher' as const }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3', lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13' }
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeQuestionAuthoringScope: async () => ({ ...command, teacherRef: 'teacher:7', classRef: 'class:9' }),
  })
  await assert.rejects(() => owner.authorizePublish(command), (error: any) => error?.code === 'invalid_state')
})
