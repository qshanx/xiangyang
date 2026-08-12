import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { BlockifyService } from '../src/blockify/blockify.service'

test('lightClean 保留合法代理对并移除孤立代理项', () => {
  const service = new BlockifyService({} as any)
  const cleaned = service.lightClean(`教材🧠\uD800正文\uDC00𝔸`)

  assert.equal(cleaned, '教材🧠正文𝔸')
  assert.doesNotThrow(() => JSON.parse(JSON.stringify({ cleaned })))
})

test('跨页断开的同一句原文至少在一个 RAG chunk 中保持连续', () => {
  const service = new BlockifyService({} as any)
  const blocks: any[] = [
    {
      blockIndex: 0,
      blockType: 'body',
      normalizedContent: '青藏高原地势高耸，海拔高，空气稀薄，日',
      isRagEligible: true,
      source: { pageNumber: 99 },
    },
    {
      blockIndex: 1,
      blockType: 'body',
      normalizedContent: '照充足，太阳辐射强烈，气温年较差小。',
      isRagEligible: true,
      source: { pageNumber: 100 },
    },
  ]

  const chunks = service.buildChunksFromBlocks(blocks, { maxChunkSize: 35, minChunkSize: 10 })
  const compact = chunks.map(chunk => chunk.content.replace(/\s+/g, ''))

  assert.ok(compact.some(content => content.includes('海拔高，空气稀薄，日照充足，太阳辐射强烈')))
})
