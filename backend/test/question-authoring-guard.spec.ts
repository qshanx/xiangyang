import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaQuestionAuthoringScopeGuard } from '../src/learning-core/content/adapters/prisma-question-authoring-scope-guard'

test('question authoring guard fails closed before binding reads when teacher capability is absent', async () => {
  let bindingRead = false
  const guard = new PrismaQuestionAuthoringScopeGuard({ $transaction: async (work: any) => work({
    user: { findUnique: async () => null },
    class: { findUnique: async () => assert.fail('must not read class') },
    courseContentScopeBinding: { findUnique: async () => { bindingRead = true } },
  }) })
  await assert.rejects(() => guard.authorizeContentScope({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3' }), (error: any) => error?.code === 'not_found')
  assert.equal(bindingRead, false)
})

test('question authoring guard requires the persisted teacher question:view permission before reading its course scope', async () => {
  let bindingRead = false
  const guard = new PrismaQuestionAuthoringScopeGuard({ $transaction: async (work: any) => work({
    user: { findUnique: async () => ({ id: 7, status: 1, roles: [{ role: { name: 'teacher', permissions: [] } }] }) },
    class: { findUnique: async () => assert.fail('must not read class') },
    courseContentScopeBinding: { findUnique: async () => { bindingRead = true } },
  }) })
  await assert.rejects(() => guard.authorizeContentScope({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:2', bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:3' }), (error: any) => error?.code === 'not_found')
  assert.equal(bindingRead, false)
})
