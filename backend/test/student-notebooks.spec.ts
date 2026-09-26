import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { StudentNotebooksController } from '../src/student/notebooks/student-notebooks.controller'
import { createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'

test('creation trims the name and rejects invalid or reserved names before persistence', async () => {
  const created: Array<{ userId: number; name: string }> = []
  const prisma = { studentWrongQuestionNotebook: { create: async ({ data }: any) => {
    created.push(data)
    return { id: 7, name: data.name }
  } } }
  const notebooks = new StudentNotebooksService(prisma as any, {} as any)
  assert.deepEqual(await notebooks.create(4, { name: ' 数学专项 ' }), { id: 7, name: '数学专项', count: 0 })
  for (const name of ['  ', '甲'.repeat(25), '全部', '全部错题', '未分类']) {
    await assert.rejects(() => notebooks.create(4, { name }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  }
  assert.deepEqual(created, [{ userId: 4, name: '数学专项' }])
})

test('duplicate notebook names return conflict', async () => {
  const prisma = { studentWrongQuestionNotebook: { create: async () => { throw { code: 'P2002' } } } }
  await assert.rejects(() => new StudentNotebooksService(prisma as any, {} as any).create(4, { name: '数学' }),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 409)
})

test('HTTP adapter takes student identity only from the authenticated request', async () => {
  const calls: unknown[] = []
  const controller = new StudentNotebooksController({
    list: async (id: number) => { calls.push(['list', id]); return [] },
    create: async (id: number, input: unknown) => { calls.push(['create', id, input]); return { id: 1, name: '数学', count: 0 } },
    assign: async (id: number, ids: number[], notebookId: number) => { calls.push(['assign', id, ids, notebookId]); return { id: 1, name: '数学', count: 1 } },
  } as any)
  const request = { user: { id: 4, roles: ['student'] } }
  await controller.list(request)
  await controller.create(request, { name: '数学', userId: 999 } as any)
  await controller.assign(request, 1, { wrongQuestionIds: [8], userId: 999 } as any)
  assert.deepEqual(calls, [['list', 4], ['create', 4, { name: '数学' }], ['assign', 4, [8], 1]])
  assert.throws(() => controller.list({ user: { id: 4, roles: ['parent'] } }),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 403)
})

test('assignment rejects a concurrent partial update instead of reporting success', async () => {
  let committed = false
  const tx = {
    studentWrongQuestionNotebook: { findFirst: async () => ({ id: 7, name: '数学专项' }) },
    wrongQuestion: {
      count: async () => 2,
      updateMany: async () => ({ count: 1 }),
    },
  }
  type FakeTransaction = typeof tx
  const prisma = { $transaction: async (callback: (store: FakeTransaction) => Promise<unknown>) => {
    const result = await callback(tx)
    committed = true
    return result
  } }
  const notebooks = new StudentNotebooksService(prisma as any, createPrismaWrongQuestionNotebookOwner(prisma as any))
  await assert.rejects(() => notebooks.assign(4, [11, 12], 7),
    (error: unknown) => error instanceof HttpException && error.getStatus() === 404)
  assert.equal(committed, false, 'the transaction must reject rather than commit a partial assignment')
})
