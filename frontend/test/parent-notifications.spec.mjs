import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { decodeParentNotificationFeed } from '../src/modules/parent-notifications.ts'

const safeItem = {
  occurredAt: '2026-08-29T09:30:00.000Z',
  source: 'periodic_report',
  summary: '学习报告已更新',
  destination: { kind: 'periodic_report' },
}

test('家长待处理区只保留通知安全投影，拒绝额外或非法字段', () => {
  assert.deepEqual(decodeParentNotificationFeed({ items: [safeItem], nextCursor: null }), [{ summary: safeItem.summary, occurredAt: safeItem.occurredAt }])
  assert.throws(() => decodeParentNotificationFeed({ items: [{ ...safeItem, taskRef: 'daily-task:7' }], nextCursor: null }))
  assert.throws(() => decodeParentNotificationFeed({ items: [{ ...safeItem, occurredAt: '2026-08-29' }], nextCursor: null }))
})

test('Dashboard 只读取安全通知 GET，并且不把资源引用带入待处理区', () => {
  const source = readFileSync(new URL('../src/views/parent/Dashboard.vue', import.meta.url), 'utf8')
  assert.match(source, /getParentNotifications/)
  assert.match(source, /待处理事项/)
  assert.match(source, /关键通知/)
  assert.doesNotMatch(source, /notificationRef|taskRef|summaryRef/)
})
