import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ReportSourceReader } from '../src/learning-core/learning-report/implementation/report-source-reader'

const scope = { sessionId: 8, cutoffSequence: 30, subjects: ['数学'], from: null, to: null }
const rows = Array.from({ length: 31 }, (_, index) => ({
  id: index + 1, sequence: index + 1, role: 'user', content: `第 ${index + 1} 条`,
  attachments: index === 0 ? [{ assetRef: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }] : null,
}))

test('reads every authorized message in sequence through the fixed cutoff', async () => {
  const db = {
    chatSession: { findFirst: async ({ where }: any) => where.id === 8 && where.userId === 3 ? { id: 8 } : null },
    chatMessage: { findMany: async ({ where, orderBy, take }: any) => {
      assert.deepEqual(orderBy, { sequence: 'asc' })
      assert.deepEqual(where.role, { in: ['user', 'assistant'] })
      assert.deepEqual(where.OR, [{ contentType: null }, { NOT: { contentType: { startsWith: 'process_' } } }])
      return rows.filter(row => row.sequence <= where.sequence.lte && row.sequence > (where.sequence.gt || 0)).slice(0, take)
    } },
  }
  const reader = new ReportSourceReader(db as any, {
    readStaged: async (_scope: unknown, input: any) => ({ assetRef: input.assetRef }),
    withOwnerTransaction: async (callback: (scope: unknown) => Promise<unknown>) => callback({}),
  } as any, 12)
  const result = await reader.readSource(scope, 3)
  assert.equal(result.messages.length, 30)
  assert.equal(result.messages[0].id, 1)
  assert.equal(result.messages.at(-1)?.id, 30)
  assert.deepEqual(result.assetIds, ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'])
  assert.deepEqual(result.limitations, [])
})

test('rejects another learner before reading messages', async () => {
  let read = false
  const reader = new ReportSourceReader({
    chatSession: { findFirst: async () => null },
    chatMessage: { findMany: async () => { read = true; return [] } },
  } as any)
  await assert.rejects(reader.readSource(scope, 4), /report_source_forbidden/)
  assert.equal(read, false)
})

test('records unavailable attachments and never follows a legacy URL', async () => {
  const reader = new ReportSourceReader({
    chatSession: { findFirst: async () => ({ id: 8 }) },
    chatMessage: { findMany: async () => [
      { id: 1, sequence: 1, role: 'user', content: '看图', attachments: [{ url: 'https://example.invalid/private.png' }] },
      { id: 2, sequence: 2, role: 'user', content: '再看这张', attachments: [{ assetRef: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }] },
    ] },
  } as any, {
    withOwnerTransaction: async (callback: (scope: unknown) => Promise<unknown>) => callback({}),
    readStaged: async () => { throw new Error('learning_asset_not_found') },
  } as any)
  const result = await reader.readSource(scope, 3)
  assert.deepEqual(result.assetIds, [])
  assert.equal(result.limitations.length, 2)
  assert.match(result.limitations[0], /message:1/)
  assert.match(result.limitations[1], /message:2/)
  assert.equal(result.messages.length, 2)
})
