import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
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
      assert.equal(where.role, undefined)
      assert.equal(where.OR, undefined)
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
  const result = await reader.readSource({ ...scope, cutoffSequence: 2 }, 3)
  assert.deepEqual(result.assetIds, [])
  assert.equal(result.limitations.length, 2)
  assert.match(result.limitations[0], /message:1/)
  assert.match(result.limitations[1], /message:2/)
  assert.equal(result.messages.length, 2)
})

test('reports a missing cutoff message after a short tail page', async () => {
  const reader = new ReportSourceReader({
    chatSession: { findFirst: async () => ({ id: 8 }) },
    chatMessage: { findMany: async ({ where }: any) => rows.slice(0, 29).filter(row => row.sequence > where.sequence.gt) },
  } as any, undefined, 12)
  const result = await reader.readSource(scope, 3)
  assert.equal(result.messages.length, 29)
  assert.ok(result.limitations.some(item => item.startsWith('source_cutoff_missing:')))
})

test('reports a missing cutoff when the session has no source rows', async () => {
  const reader = new ReportSourceReader({
    chatSession: { findFirst: async () => ({ id: 8 }) },
    chatMessage: { findMany: async () => [] },
  } as any)
  const result = await reader.readSource(scope, 3)
  assert.deepEqual(result.messages, [])
  assert.ok(result.limitations.some(item => item.startsWith('source_cutoff_missing:')))
})

test('excludes internal process messages without claiming their sequence is missing', async () => {
  const reader = new ReportSourceReader({
    chatSession: { findFirst: async () => ({ id: 8 }) },
    chatMessage: { findMany: async () => [
      { id: 1, sequence: 1, role: 'user', content: '题目', contentType: null, attachments: null },
      { id: 2, sequence: 2, role: 'assistant', content: '处理失败', contentType: 'process_failed', attachments: null },
      { id: 3, sequence: 3, role: 'user', content: '继续', contentType: null, attachments: null },
    ] },
  } as any)
  const result = await reader.readSource({ ...scope, cutoffSequence: 3 }, 3)
  assert.deepEqual(result.messages.map(message => message.id), [1, 3])
  assert.deepEqual(result.limitations, [])
})

test('isolated PostgreSQL reads 30 stored messages and rejects another learner', { skip: !process.env.LEARNING_REPORT_TEST_DATABASE_URL }, async () => {
  const url = new URL(process.env.LEARNING_REPORT_TEST_DATABASE_URL!)
  assert.equal(url.protocol, 'postgresql:')
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.pathname, '/learning_report_test')
  const prisma = new PrismaClient({ datasources: { db: { url: url.href } } })
  try {
    const suffix = `${process.pid}-${Date.now()}`
    const owner = await prisma.user.create({ data: { username: `report-owner-${suffix}`, password: 'test-only', name: '报告学生' } })
    const other = await prisma.user.create({ data: { username: `report-other-${suffix}`, password: 'test-only', name: '另一学生' } })
    const session = await prisma.chatSession.create({ data: { userId: owner.id, subject: '数学' } })
    await prisma.chatMessage.createMany({ data: Array.from({ length: 31 }, (_, index) => ({
      sessionId: session.id, sequence: index + 1, role: 'user', content: `真实消息 ${index + 1}`,
    })) })
    const reader = new ReportSourceReader(prisma, undefined, 12)
    const source = await reader.readSource({ ...scope, sessionId: session.id }, owner.id)
    assert.equal(source.messages.length, 30)
    assert.equal(source.messages[0].content, '真实消息 1')
    assert.equal(source.messages.at(-1)?.content, '真实消息 30')
    assert.deepEqual(source.limitations, [])
    await assert.rejects(reader.readSource({ ...scope, sessionId: session.id }, other.id), /report_source_forbidden/)
  } finally {
    await prisma.$disconnect()
  }
})
