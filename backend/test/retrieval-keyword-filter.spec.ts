import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { RetrievalService } from '../src/rag/retrieval.service'

test('lexical retrieval ignores generic textbook wording while retaining the subject term', () => {
  const service = Object.create(RetrievalService.prototype) as RetrievalService
  const keywords = (service as any).extractKeywords('本教材是否介绍量子纠缠函数？') as string[]

  assert.ok(keywords.includes('量子纠缠'))
  assert.equal(keywords.includes('教材'), false)
  assert.equal(keywords.includes('是否'), false)
  assert.equal(keywords.includes('介绍'), false)
})
