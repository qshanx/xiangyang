import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createParentSelfAccountResource, decodeParentSelfAccount } from '../src/modules/parent-self-account.ts'

const account = { username: 'guardian_account', name: '王家长', phone: '13800138000', createdAt: '2026-08-01T08:00:00.000Z', accountStateVersion: 'A'.repeat(43) }

test('家长账户仅解码本人安全账户投影', async () => {
  assert.deepEqual(decodeParentSelfAccount({ data: account }), { name: account.name, phone: account.phone, createdAt: account.createdAt, accountStateVersion: account.accountStateVersion })
  assert.throws(() => decodeParentSelfAccount({ data: { ...account, userId: 8 } }))
  assert.throws(() => decodeParentSelfAccount({ data: { ...account, createdAt: '2026-08-01' } }))
  assert.throws(() => decodeParentSelfAccount({ data: { ...account, accountStateVersion: 'invalid' } }))
  const resource = createParentSelfAccountResource(async () => ({ data: account }))
  resource.refresh(); await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(resource.state.value, { status: 'loaded', account: { name: account.name, phone: account.phone, createdAt: account.createdAt, accountStateVersion: account.accountStateVersion } })
  resource.dispose()
})

test('家长个人中心消费本人账户资源，关系卡片保持只读', () => {
  const source = readFileSync(new URL('../src/views/parent/Profile.vue', import.meta.url), 'utf8')
  assert.match(source, /getParentSelfAccount/)
  assert.match(source, /createParentSelfAccountResource/)
  assert.match(source, /updateParentSelfAccount/)
  assert.match(source, /changeParentAccountPassword/)
  assert.match(source, /authStore\.logout/)
  assert.match(source, /relationResource/)
  assert.doesNotMatch(source, /unlink|deleteParentGuardian|解绑孩子/)
})

test('家长资料同字段同版本的网络重试复用幂等键', async () => {
  const keys = []
  const inputs = []
  const resource = createParentSelfAccountResource({
    read: async () => ({ data: account }),
    update: async (input, key) => { inputs.push(input); keys.push(key); throw new Error('network') },
    changePassword: async () => ({ data: { changed: true } }),
  }, () => 'parent-key')
  await resource.refresh()
  await resource.updateName('新姓名')
  await resource.updateName('新姓名')
  assert.deepEqual(keys, ['parent-key', 'parent-key'])
  assert.deepEqual(inputs, [
    { name: '新姓名', expectedAccountStateVersion: account.accountStateVersion },
    { name: '新姓名', expectedAccountStateVersion: account.accountStateVersion },
  ])
  resource.dispose()
})

test('家长资料 409 刷新账户并要求重新确认', async () => {
  const newer = { ...account, accountStateVersion: 'B'.repeat(43), name: '另一会话姓名' }
  let reads = 0
  const resource = createParentSelfAccountResource({
    read: async () => ({ data: reads++ === 0 ? account : newer }),
    update: async () => { throw { response: { data: { code: 'account_version_conflict' } } } },
    changePassword: async () => ({ data: { changed: true } }),
  })
  await resource.refresh()
  await resource.updateName('新姓名')
  assert.deepEqual(resource.state.value, { status: 'loaded', account: { name: newer.name, phone: newer.phone, createdAt: newer.createdAt, accountStateVersion: newer.accountStateVersion } })
  assert.deepEqual(resource.nameState.value, { status: 'failed', message: '资料已变化，请确认最新内容后再保存。' })
  resource.dispose()
})
