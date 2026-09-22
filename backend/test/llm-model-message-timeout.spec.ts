import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LlmService } from '../src/rag/llm.service'

test('pre-built test-center messages raise a short model timeout to the requested floor', async () => {
  const prisma: any = { aiModel: { findUnique: async () => ({ id: 1, provider: 'ollama', modelCode: 'synthetic', timeoutMs: 15_000, encryptedApiKey: '' }) } }
  const service = new LlmService(prisma, {} as any, {} as any)
  let model: any
  ;(service as any).callAdapterChat = async (_question: string, _system: string, selected: unknown) => {
    model = selected
    return '结构化结果'
  }

  const content = await service.completeWithModelMessages(1, [{ role: 'user', content: '试卷文本' }], 100, 0.1, undefined, undefined, 60_000)
  assert.equal(content, '结构化结果')
  assert.equal(model.timeoutMs, 60_000)
})
