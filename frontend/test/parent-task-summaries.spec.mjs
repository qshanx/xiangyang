import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createParentTaskSummaryResource } from '../src/modules/parent-task-summaries.ts'
import { createParentTaskSummaryChildrenResource } from '../src/modules/parent-task-summary-children.ts'
import { invalidateSessionEpoch } from '../src/modules/auth-session.ts'

const safeItem = {
  safeTitle: '练习任务',
  lastReminderAt: '2026-08-28T07:00:00.000Z',
  destination: { kind: 'parent_task_summary', ref: 'pts1.opaque.ciphertext.tag' },
}

test('任务摘要前端仅解码白名单字段，拒绝 raw task 与私密文本', async () => {
  const resource = createParentTaskSummaryResource(async () => ({ data: { items: [{ ...safeItem, taskRef: 'daily-task:10', message: 'private' }], cursor: null } }))
  resource.refresh()
  await tick()
  assert.deepEqual(resource.state.value, { status: 'loaded', items: [safeItem], cursor: null })
  assert.equal(JSON.stringify(resource.state.value).includes('daily-task:'), false)
  assert.equal(JSON.stringify(resource.state.value).includes('private'), false)
})

test('会话 epoch 变化与新刷新会 abort、清空并丢弃旧响应', async () => {
  const pending = []
  const resource = createParentTaskSummaryResource(signal => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')))
    pending.push(resolve)
  }))
  resource.refresh()
  resource.refresh()
  pending[0]?.({ data: { items: [safeItem], cursor: null } })
  await tick()
  assert.equal(resource.state.value.status, 'loading')
  invalidateSessionEpoch()
  pending[1]?.({ data: { items: [safeItem], cursor: null } })
  await tick()
  assert.equal(resource.state.value.status, 'failed')
})

test('通知中心只接入授权孩子与安全通知摘要，不再读取兼容 reminder outbox', () => {
  const source = readFileSync(new URL('../src/views/parent/Notifications.vue', import.meta.url), 'utf8')
  assert.match(source, /getParentNotifications/)
  assert.match(source, /getParentTaskSummaryChildren/)
  assert.match(source, /createParentNotificationResource/)
  assert.match(source, /createParentTaskSummaryChildrenResource/)
  assert.doesNotMatch(source, /getParentChildren|getParentReminders|taskTitle|item\.message|item\.reply|supportRef/)
})

test('孩子授权清单以 epoch、abort 和 run key 丢弃旧响应，且只自动选择 shared_self', async () => {
  const pending = []
  const resource = createParentTaskSummaryChildrenResource(signal => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')))
    pending.push(resolve)
  }))
  resource.refresh()
  resource.refresh()
  pending[0]?.({ data: [{ id: 8, name: '旧孩子', accessMode: 'shared_self' }] })
  await tick()
  assert.deepEqual(resource.children.value, [])
  pending[1]?.({ data: [{ id: 8, name: '独立家长孩子', accessMode: 'guardian_binding' }] })
  await tick()
  assert.equal(resource.selectedChildId.value, null)
  invalidateSessionEpoch()
  assert.deepEqual(resource.children.value, [])
  assert.equal(resource.selectedChildId.value, null)
  resource.dispose()
})

function tick() { return new Promise(resolve => setImmediate(resolve)) }
