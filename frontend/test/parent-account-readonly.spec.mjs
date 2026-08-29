import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createParentSelfAccountResource, decodeParentSelfAccount } from '../src/modules/parent-self-account.ts'

const account = { username: 'guardian_account', name: '王家长', phone: '13800138000', createdAt: '2026-08-01T08:00:00.000Z' }

test('家长账户仅解码本人安全账户投影', async () => {
  assert.deepEqual(decodeParentSelfAccount({ data: account }), { name: account.name, phone: account.phone, createdAt: account.createdAt })
  assert.throws(() => decodeParentSelfAccount({ data: { ...account, userId: 8 } }))
  assert.throws(() => decodeParentSelfAccount({ data: { ...account, createdAt: '2026-08-01' } }))
  const resource = createParentSelfAccountResource(async () => ({ data: account }))
  resource.refresh(); await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(resource.state.value, { status: 'loaded', account: { name: account.name, phone: account.phone, createdAt: account.createdAt } })
  resource.dispose()
})

test('家长个人中心只读消费本人账户 GET，不显示 username 或编辑入口', () => {
  const source = readFileSync(new URL('../src/views/parent/Profile.vue', import.meta.url), 'utf8')
  assert.match(source, /getParentSelfAccount/)
  assert.match(source, /createParentSelfAccountResource/)
  assert.doesNotMatch(source, /account\.username|updateParent|password|编辑资料/)
})
