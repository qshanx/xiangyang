import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createParentNotificationResource, decodeParentNotificationPage } from '../src/modules/parent-notifications.ts'

const item = {
  occurredAt: '2026-08-29T09:30:00.000Z',
  source: 'periodic_report',
  summary: '学习报告已更新',
  destination: { kind: 'periodic_report' },
}

test('通知中心仅解码安全 feed 字段并保留受限分页游标', async () => {
  assert.deepEqual(decodeParentNotificationPage({ data: { items: [item], nextCursor: null } }), { items: [item], nextCursor: null })
  assert.equal(decodeParentNotificationPage({ data: { items: [{ ...item, reportPayload: 'private' }], nextCursor: null } }), null)
  const resource = createParentNotificationResource(async () => ({ data: { items: [item], nextCursor: null } }))
  resource.refresh(); await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(resource.state.value, { status: 'loaded', items: [item], nextCursor: null })
  resource.dispose()
})

test('通知中心消费安全通知 GET 与授权孩子选择，不再读取旧任务摘要', () => {
  const source = readFileSync(new URL('../src/views/parent/Notifications.vue', import.meta.url), 'utf8')
  assert.match(source, /getParentNotifications/)
  assert.match(source, /createParentNotificationResource/)
  assert.doesNotMatch(source, /getParentTaskSummaries|createParentTaskSummaryResource|destination\.ref/)
})
