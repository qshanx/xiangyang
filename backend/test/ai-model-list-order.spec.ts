import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { AiModelsService } from '../src/ai-models/ai-models.service'

function model(id: number, connectionStatus: number, sortOrder: number) {
  return {
    id,
    name: `模型 ${id}`,
    displayName: null,
    provider: 'deepseek',
    modelCode: `model-${id}`,
    encryptedApiKey: '',
    apiEndpoint: null,
    maxTokensLimit: 4096,
    tokenPriceInput: null,
    tokenPriceOutput: null,
    isActive: 1,
    connectionStatus,
    lastTestedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    usageTag: null,
    temperature: null,
    topP: null,
    timeoutMs: null,
    allowStudentSelect: 0,
    isDefault: 0,
    fallbackModelId: null,
    systemPrompt: null,
    fallbackModel: null,
    sortOrder,
  }
}

test('model management lists successfully tested models first before pagination', async () => {
  const records = [
    model(1, 2, 1),
    model(2, 1, 3),
    model(3, 0, 2),
    model(4, 1, 4),
  ]
  let findManyInput: any
  const prisma = {
    aiModel: {
      findMany: async (input: any) => {
        findManyInput = input
        return records
      },
      count: async () => records.length,
    },
  }
  const service = new AiModelsService(prisma as any, {} as any)

  const firstPage = await service.findAll({ page: 1, pageSize: 2 })
  const secondPage = await service.findAll({ page: 2, pageSize: 2 })

  assert.deepEqual(firstPage.list.map(item => item.id), [2, 4])
  assert.deepEqual(secondPage.list.map(item => item.id), [1, 3])
  assert.deepEqual(findManyInput.orderBy, { sortOrder: 'asc' })
  assert.equal(findManyInput.skip, undefined)
  assert.equal(findManyInput.take, undefined)
})
