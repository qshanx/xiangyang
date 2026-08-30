import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { QuestionAuthoringOwner } from '../src/learning-core/content/implementation/question-authoring-owner'

test('content publish does not require placement refs', async () => {
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, { authorizeContentScope: async () => ({ teacherRef: 'teacher:7', classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3' }), authorizePlacementScope: async () => assert.fail('not used') })
  await owner.authorizeContentPublish({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3' })
})

test('placement rejects a scope proof from another class', async () => {
  const command = { actor: { actorId: 'teacher:7' as const, role: 'teacher' as const }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3', lessonRef: 'lesson:8', primaryKnowledgePointRef: 'knowledge-point:13' }
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as any, {
    authorizeContentScope: async () => assert.fail('not used'),
    authorizePlacementScope: async () => ({ ...command, teacherRef: 'teacher:7', classRef: 'class:9' }),
  })
  await assert.rejects(() => owner.authorizePlacement(command), (error: any) => error?.code === 'invalid_state')
})
