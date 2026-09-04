import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { ACTIVE_ROLE_KEY } from '../src/auth/decorators/active-role.decorator'
import { PERMISSION_KEY } from '../src/auth/decorators/permission.decorator'
import { RagRebuildOperatorController } from '../src/knowledge-admin/rag-rebuild-operator.controller'
import { RagRebuildOperatorService } from '../src/knowledge-admin/rag-rebuild-operator.service'

function makeService(options: { claimCount?: number; operation?: 'ocr' | 'reembed'; fail?: boolean } = {}) {
  const updates: any[] = []
  const prisma: any = {
    ragRebuildGrant: {
      updateMany: async (input: any) => {
        updates.push(input)
        return { count: options.claimCount ?? 1 }
      },
      findFirst: async () => ({ id: 7 }),
      update: async (input: any) => updates.push(input),
    },
  }
  const knowledgeAdmin: any = {
    ocrDocument: async () => {
      if (options.fail) throw new Error('ocr unavailable')
      return { chunksCreated: 12 }
    },
    reembedDocument: async () => {
      if (options.fail) throw new Error('embedding unavailable')
      return { totalEmbeddings: 34 }
    },
  }
  return { service: new RagRebuildOperatorService(prisma, knowledgeAdmin), updates }
}

test('受限重建账号只能消费自己的 pending 单文档 OCR 授权一次', async () => {
  const { service, updates } = makeService()
  const result = await service.execute({ userId: 9, documentId: 18, operation: 'ocr' })

  assert.deepEqual(result, { operation: 'ocr', documentId: 18, status: 'completed', chunksCreated: 12 })
  assert.equal(updates[0].where.userId, 9)
  assert.equal(updates[0].where.documentId, 18)
  assert.equal(updates[0].where.operation, 'ocr')
  assert.equal(updates[0].where.status, 'pending')
  assert.equal(updates[1].data.status, 'completed')
})

test('没有有效 grant 时不触发教材处理', async () => {
  const { service } = makeService({ claimCount: 0 })
  await assert.rejects(
    () => service.execute({ userId: 9, documentId: 18, operation: 'reembed' }),
    /没有这份教材的有效一次性重建授权/,
  )
})

test('重建失败会锁定 grant，不能隐式重试', async () => {
  const { service, updates } = makeService({ fail: true })
  await assert.rejects(
    () => service.execute({ userId: 9, documentId: 18, operation: 'ocr' }),
    /一次性授权已锁定/,
  )
  const failure = updates[updates.length - 1]
  assert.equal(failure.data.status, 'failed')
  assert.equal(failure.data.failureCode, 'operation_failed')
})

test('处理成功后无法落库终态时保留 running，拒绝自动重试', async () => {
  const { service, updates } = makeService()
  updates.push = ((original) => function (value: any) {
    if (value?.data?.status === 'completed') throw new Error('audit storage unavailable')
    return original.call(this, value)
  })(updates.push)
  await assert.rejects(
    () => service.execute({ userId: 9, documentId: 18, operation: 'ocr' }),
    /audit storage unavailable/,
  )
  assert.equal(updates.some((item: any) => item?.data?.status === 'failed'), false)
})

test('操作员路由固定绑定独立角色和唯一执行权限', () => {
  assert.equal(Reflect.getMetadata(ACTIVE_ROLE_KEY, RagRebuildOperatorController), 'rag_rebuild_operator')
  assert.deepEqual(
    Reflect.getMetadata(PERMISSION_KEY, RagRebuildOperatorController.prototype.ocr),
    ['rag_rebuild:execute'],
  )
  assert.deepEqual(
    Reflect.getMetadata(PERMISSION_KEY, RagRebuildOperatorController.prototype.reembed),
    ['rag_rebuild:execute'],
  )
})
