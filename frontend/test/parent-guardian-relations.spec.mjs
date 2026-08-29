import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createParentGuardianRelationResource, decodeParentGuardianRelationManagement } from '../src/modules/parent-guardian-relations.ts'

const relation = { relationRef: 'guardian-relation:7', displayName: '小明', relationshipLabel: 'mother' }
const safeRelation = { displayName: relation.displayName, relationshipLabel: relation.relationshipLabel }
const binding = { mode: 'guardian_binding', relations: [relation], auditRef: 'guardian-relation-management:1' }

test('孩子关系摘要只解码安全关系投影与严格 ApiResponse 包络', async () => {
  assert.deepEqual(decodeParentGuardianRelationManagement({ data: binding }), { mode: 'guardian_binding', relations: [safeRelation] })
  assert.deepEqual(decodeParentGuardianRelationManagement({ data: { mode: 'shared_self', auditRef: 'guardian-relation-management:1' } }), { mode: 'shared_self' })
  assert.equal(decodeParentGuardianRelationManagement({ data: { ...binding, childId: 8 } }), null)
  assert.equal(decodeParentGuardianRelationManagement({ data: { ...binding, relations: [{ ...relation, childId: 8 }] } }), null)
  const resource = createParentGuardianRelationResource(async () => ({ data: binding }))
  resource.refresh(); await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(resource.state.value, { status: 'loaded', management: { mode: 'guardian_binding', relations: [safeRelation] } })
  resource.dispose()
})

test('家长个人中心只读消费关系摘要，不含解绑或写操作', () => {
  const source = readFileSync(new URL('../src/views/parent/Profile.vue', import.meta.url), 'utf8')
  assert.match(source, /getParentGuardianRelations/)
  assert.match(source, /createParentGuardianRelationResource/)
  assert.doesNotMatch(source, /解绑|解除授权|request\.delete|ElMessageBox/)
  assert.doesNotMatch(source, /auditRef|childId|relationRef|username/)
})
