import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import type { LearningAccess } from '../src/learning-core/public/v1'
import { ParentGuardianRelationManagementController } from '../src/parent/parent-guardian-relation-management.controller'

function access(): LearningAccess {
  return {
    authorize: async () => { throw new Error('not used') },
    listAuthorizedLearners: async () => { throw new Error('not used') },
    listAuthorizedClasses: async () => { throw new Error('not used') },
    listBoundLearners: async () => { throw new Error('not used') },
    changeRelation: async () => { throw new Error('not used') },
    listGuardianRelationManagement: async () => ({ mode: 'guardian_binding', relations: [{ relationRef: 'guardian-relation:2', displayName: '小林', relationshipLabel: 'mother' }], auditRef: 'audit:2' }),
    unbindGuardianRelation: async () => ({ outcome: 'unbound', relationRef: 'guardian-relation:2', auditRef: 'event:2', replayed: false }),
  }
}

const req = { user: { id: 7, activeRole: 'parent' }, headers: { 'x-request-id': 'request:55', 'x-correlation-id': 'correlation:55', 'idempotency-key': 'unbind:55' } }

test('parent guardian-relation adapter uses only the management public methods and whitelists DTOs', async () => {
  const controller = new ParentGuardianRelationManagementController(access())
  assert.deepEqual(await controller.list({}, req), { mode: 'guardian_binding', relations: [{ relationRef: 'guardian-relation:2', displayName: '小林', relationshipLabel: 'mother' }], auditRef: 'audit:2' })
  assert.deepEqual(await controller.unbind('guardian-relation:2', {}, undefined, req), { relationRef: 'guardian-relation:2', status: 'unbound', auditRef: 'event:2', replayed: false })
})

test('parent guardian-relation adapter rejects query, body and invalid path before core', async () => {
  let calls = 0
  const controller = new ParentGuardianRelationManagementController({ ...access(), listGuardianRelationManagement: async () => { calls += 1; throw new Error('must not call') } })
  await assert.rejects(() => controller.list({ childId: '8' }, req), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.unbind('guardian-relation:2', {}, {}, req), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.unbind('guardian-relation:0', {}, undefined, req), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  assert.equal(calls, 0)
})
