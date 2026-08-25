import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { HttpEmbeddingAdapter } from '../src/learning-core/adapters/ai-gateway/http-embedding.adapter'
import { InMemoryEmbeddingAdapter } from '../src/learning-core/adapters/in-memory/in-memory-embedding.adapter'
import { EmbeddingError } from '../src/learning-core/ports/embedding.port'
import { EmbeddingService } from '../src/rag/embedding.service'

test('Gateway embedding Adapter sends only the alias and normalized embedding input', async () => {
  const requests: any[] = []
  const adapter = new HttpEmbeddingAdapter({
    baseUrl: 'https://gateway.example/',
    accessSecret: 'gateway-secret',
  }, async (url, options: any) => {
    requests.push({ url, options })
    return new Response(JSON.stringify({
      data: [
        { index: 1, embedding: [0, 1] },
        { index: 0, embedding: [1, 0] },
      ],
    }), { status: 200 })
  })

  const vectors = await adapter.embed({
    modelAlias: 'textbook-embedding',
    texts: ['第一段', '第二段'],
    dimension: 2,
    textType: 'document',
  })

  assert.deepEqual(vectors, [[1, 0], [0, 1]])
  assert.equal(requests[0].url, 'https://gateway.example/v1/embeddings')
  assert.equal(requests[0].options.headers.Authorization, 'Bearer gateway-secret')
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    model: 'textbook-embedding',
    input: ['第一段', '第二段'],
    dimension: 2,
    text_type: 'document',
  })
})

test('Gateway embedding Adapter maps stable Gateway errors without accepting provider credentials', async () => {
  const adapter = new HttpEmbeddingAdapter({ baseUrl: 'https://gateway.example', accessSecret: 'gateway-secret' }, async () => (
    new Response(JSON.stringify({ error: { code: 'model_not_available', message: 'missing alias' } }), { status: 400 })
  ))

  await assert.rejects(
    () => adapter.embed({ modelAlias: 'missing', texts: ['x'], dimension: 2, textType: 'query' }),
    error => error instanceof EmbeddingError && error.code === 'model_not_available',
  )
})

test('EmbeddingService uses the Gateway port when the feature is explicitly enabled', async () => {
  const port = new InMemoryEmbeddingAdapter({ 'textbook-embedding': [[1, 0], [0, 1]] })
  const service = new EmbeddingService({} as any, undefined, {
    provider: 'gateway',
    model: 'textbook-embedding',
    dimension: 2,
    batchSize: 10,
  }, port)

  assert.deepEqual(await service.embedTexts(['第一段', '第二段']), [[1, 0], [0, 1]])
  assert.deepEqual(port.requests, [{
    modelAlias: 'textbook-embedding',
    texts: ['第一段', '第二段'],
    dimension: 2,
    textType: 'document',
  }])
})
