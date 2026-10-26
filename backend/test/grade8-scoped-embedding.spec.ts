import 'reflect-metadata'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { EmbeddingService } from '../src/rag/embedding.service'
import { RetrievalService } from '../src/rag/retrieval.service'
import { textbookEmbeddingTarget } from '../src/rag/textbook-embedding-policy'

const identity = { documentId: 392, knowledgeBaseId: 56, sourceHash: 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7', parserVersion: 'codex-structured-textbook-rag/v3' }
const target = textbookEmbeddingTarget(identity)!
const vector = (axis: number) => Array.from({ length: 1024 }, (_, index) => index === axis ? 1 : 0)

test('only the approved grade-eight source selects the scoped target', () => {
  assert.deepEqual(target, { modelAlias: 'grade8-math-embedding-v1', dimension: 1024, qualityModelAlias: 'coach-main' })
  for (const changed of [{ documentId: 522 }, { knowledgeBaseId: 63 }, { sourceHash: 'b'.repeat(64) }, { parserVersion: 'codex-page-reviewed-textbook/v1' }, { documentId: undefined }]) {
    assert.equal(textbookEmbeddingTarget({ ...identity, ...changed }), undefined)
  }
})

test('scoped document and query embedding use the same Gateway target while global lexical stays unchanged', async () => {
  const calls: any[] = []
  const service = new EmbeddingService({} as any, undefined, { provider: 'lexical', batchSize: 2 }, {
    embed: async input => { calls.push(input); return input.texts.map(() => vector(0)) },
  })
  assert.equal(service.isLexicalMode(), true)
  await service.embedVersionTexts(['one', 'two', 'three'], target, 'document')
  await service.embedVersionTexts(['question'], target, 'query')
  assert.deepEqual(calls.map(call => [call.modelAlias, call.dimension, call.textType, call.texts.length]), [
    [target.modelAlias, 1024, 'document', 2], [target.modelAlias, 1024, 'document', 1], [target.modelAlias, 1024, 'query', 1],
  ])
  for (const invalid of [[], [vector(0).slice(1)], [Array(1024).fill(0)], [[NaN, ...vector(0).slice(1)]]]) {
    const bad = new EmbeddingService({} as any, undefined, { provider: 'lexical' }, { embed: async () => invalid })
    await assert.rejects(bad.embedVersionTexts(['one'], target, 'document'), /VECTOR_INTEGRITY/)
  }
})

test('grade-eight version embedding keeps a 25-chunk textbook inside the proven Gateway batch size', async () => {
  const calls: number[] = []
  const service = new EmbeddingService({} as any, undefined, { provider: 'lexical' }, {
    embed: async input => {
      calls.push(input.texts.length)
      if (input.texts.length > 2) throw new Error('gateway batch exceeds the verified limit')
      return input.texts.map((_, index) => vector(index))
    },
  })

  const result = await service.embedVersionTexts(
    Array.from({ length: 25 }, (_, index) => `textbook chunk ${index}`),
    target,
    'document',
  )

  assert.equal(result.length, 25)
  assert.equal(Math.max(...calls), 2)
  assert.deepEqual(calls, [...Array(12).fill(2), 1])
})

function harness() {
  const generation = { status: 'ready', modelAlias: target.modelAlias, dimension: 1024, _count: { vectors: 2 } }
  const current = { id: 21, status: 'ready', parserVersion: identity.parserVersion, sourceFileHash: identity.sourceHash,
    sourceFileNameSnapshot: '八上数学.pdf', sourceFileType: 'pdf', retrievalMode: 'vector', retrievalModelAlias: target.modelAlias,
    retrievalDimension: 1024, _count: { chunks: 2 }, retrievalPointer: { embeddingGenerationId: 31, embeddingGeneration: generation } }
  const document = { id: 392, knowledgeBaseId: 56, fileHash: identity.sourceHash, fileType: 'pdf', fileName: '八上数学.pdf',
    currentReadyVersionId: 21, currentReadyVersion: current, _count: { chunks: 0 } }
  const chunks = ['乘法计算', '平均数与集中趋势'].map((content, index) => ({ id: 71 + index, content, chunkIndex: index, metadata: { pageStart: 5 + index * 50, pageEnd: 5 + index * 50, sectionCode: index ? '3-1' : '1-1' } }))
  const state = { missing: false, fail: false, queries: [] as any[], legacyReads: 0 }
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [document] },
    knowledgeChunk: { findMany: async () => { state.legacyReads++; throw Error('legacy must not be queried for this scope') } },
    documentEmbeddingVector: { findMany: async ({ where }: any) => {
      assert.deepEqual(where.OR, [{ documentVersionId: 21, embeddingGenerationId: 31 }])
      assert.equal(where.embeddingGeneration.modelAlias, target.modelAlias)
      assert.equal(where.dimension, 1024)
      return chunks.slice(0, state.missing ? 1 : 2).map((chunk, index) => ({ chunk, vector: vector(index), documentVersionId: 21, documentVersion: { documentId: 392 } }))
    } },
  }
  const embedder: any = { isLexicalMode: () => true, cosineSimilarity: (a: number[], b: number[]) => a.reduce((sum, value, index) => sum + value * b[index], 0),
    embedVersionTexts: async (texts: string[], actualTarget: any, type: string) => {
      state.queries.push({ texts, actualTarget, type }); if (state.fail) throw Error('Gateway unavailable'); return [vector(1)]
    } }
  return { service: new RetrievalService(prisma, embedder, {} as any), current, generation, state }
}

test('semantic paraphrase retrieves the correct immutable chunk with its original page without legacy keyword fallback', async () => {
  const { service, state } = harness()
  const result = await service.retrieve('central tendency', [56], 1)
  assert.equal(result[0].content, '平均数与集中趋势')
  assert.equal(result[0].documentId, 392)
  assert.equal(result[0].documentVersionId, 21)
  assert.equal(result[0].pageStart, 55)
  assert.equal(state.legacyReads, 0)
  assert.deepEqual(state.queries, [{ texts: ['central tendency'], actualTarget: target, type: 'query' }])
})

test('wrong generation target, incomplete vectors or query failure never masquerade as successful semantic retrieval', async () => {
  for (const change of [{ status: 'building' }, { dimension: 768 }, { modelAlias: 'different-model' }, { _count: { vectors: 1 } }]) {
    const { service, generation } = harness(); Object.assign(generation, change)
    await assert.rejects(service.retrieve('central tendency', [56]), /语义索引/)
  }
  for (const field of ['missing', 'fail'] as const) {
    const { service, state } = harness(); state[field] = true
    await assert.rejects(service.retrieve('central tendency', [56]), /语义/)
    assert.equal(state.legacyReads, 0)
  }
})

test('mixed selection keeps other books lexical and never includes their vectors in the grade-eight target', async () => {
  const { service, state } = harness()
  const prisma = (service as any).prisma
  const originalDocuments = prisma.knowledgeDocument.findMany
  prisma.knowledgeDocument.findMany = async () => [...await originalDocuments(), { id: 390, knowledgeBaseId: 55, fileName: 'Other book.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), currentReadyVersionId: null, _count: { chunks: 1 } }]
  let legacyWhere: any
  prisma.knowledgeChunk.findMany = async ({ where }: any) => { legacyWhere = where; return [{ id: 99, documentId: 390, content: 'central tendency other book', metadata: { pageStart: 2 }, chunkIndex: 0, document: { fileName: 'Other book.pdf', knowledgeBaseId: 55 } }] }
  prisma.documentVersionChunk = { findMany: async ({ where }: any) => { assert.deepEqual(where.documentVersion.document.AND[1].id.notIn, [392]); return [] } }
  const results = await service.retrieve('central tendency', [56, 55])
  assert.ok(results.some(row => row.documentId === 390 && row.documentVersionId === undefined))
  assert.ok(results.some(row => row.documentId === 392 && row.documentVersionId === 21))
  assert.deepEqual(legacyWhere.document.AND[1].id.in, [390])
  assert.equal(state.queries.length, 1)
})

test('a vector-ready snapshot keeps its generation during a later root switch', async () => {
  const { service, current } = harness()
  const snapshot = await (service as any).captureSnapshot([56])
  current.id = 22
  const results = await service.retrieve('central tendency', [56], 1, undefined, undefined, snapshot)
  assert.equal(results[0].documentVersionId, 21)
})

test('eight-grade release route reuses the domestic key and pins one embedding model and dimension', () => {
  const manifest = Object.fromEntries(readFileSync(join(process.cwd(), '../prototypes/ai-gateway-prototype/runtime.domestic.env'), 'utf8').split(/\r?\n/).filter(line => /^[A-Z][A-Z0-9_]*=/.test(line)).map(line => { const index = line.indexOf('='); return [line.slice(0, index), line.slice(index + 1)] }))
  const routes = JSON.parse(manifest.AI_GATEWAY_EMBEDDING_ROUTES)
  assert.deepEqual(routes, { 'grade8-math-embedding-v1': { model: 'text-embedding-v4', endpointEnv: 'GRADE8_MATH_EMBEDDING_ENDPOINT', apiKeyEnv: 'DASHSCOPE_API_KEY', dimension: 1024 } })
  assert.equal(manifest.GRADE8_MATH_EMBEDDING_ENDPOINT, 'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding')
  assert.equal(manifest.EMBEDDING_PROVIDER, undefined, 'release must not switch all business knowledge bases')
  assert.equal(manifest.DASHSCOPE_API_KEY, undefined, 'provider credentials remain outside source control')

  const releaseProbe = readFileSync(join(process.cwd(), '../deploy/scripts/verify-ai-gateway-model.sh'), 'utf8')
  assert.match(releaseProbe, /\/v1\/embeddings/)
  assert.match(releaseProbe, /text_type: 'document'/)
  assert.match(releaseProbe, /text_type: 'query'/)
  assert.match(releaseProbe, /embedding\.length !== dimension/)
})

async function runReleaseProbe(invalidQuery = false, routeDimension = 1024) {
  const requests: any[] = []
  const server = createServer((request, response) => {
    let raw = ''
    request.setEncoding('utf8')
    request.on('data', chunk => { raw += chunk })
    request.on('end', () => {
      const body = raw ? JSON.parse(raw) : {}
      if (request.url === '/v1/chat/completions') {
        response.setHeader('content-type', 'application/json')
        response.end(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }))
        return
      }
      if (request.url === '/v1/embeddings') {
        requests.push(body)
        const dimension = invalidQuery && body.text_type === 'query' ? 1023 : 1024
        response.setHeader('content-type', 'application/json')
        response.end(JSON.stringify({ data: body.input.map((_: string, index: number) => ({ index, embedding: Array(dimension).fill(0.25) })) }))
        return
      }
      response.statusCode = 200
      response.setHeader('content-type', 'audio/wav')
      response.end('RIFF-probe')
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const directory = mkdtempSync(join(tmpdir(), 'grade8-release-probe-'))
  const sharedEnv = join(directory, 'shared.env')
  const runtimeEnv = join(directory, 'runtime.env')
  writeFileSync(sharedEnv, 'GATEWAY_SECRET=probe-secret\n')
  writeFileSync(runtimeEnv, [
    'AI_GATEWAY_TTS_MODEL_ALIAS=student-en-gb',
    `AI_GATEWAY_EMBEDDING_ROUTES={"grade8-math-embedding-v1":{"model":"text-embedding-v4","endpointEnv":"GRADE8_MATH_EMBEDDING_ENDPOINT","apiKeyEnv":"DASHSCOPE_API_KEY","dimension":${routeDimension}}}`,
    '',
  ].join('\n'))
  const script = join(process.cwd(), '../deploy/scripts/verify-ai-gateway-model.sh')
  const child = spawn('bash', [script, '--env-file', sharedEnv, '--runtime-env', runtimeEnv, '--port', String(address.port)], {
    env: { ...process.env, AI_GATEWAY_MODEL_PROBE_TIMEOUT_SECONDS: '5' },
  })
  let output = ''
  child.stdout.on('data', chunk => { output += chunk })
  child.stderr.on('data', chunk => { output += chunk })
  const [status] = await once(child, 'close') as [number]
  await new Promise<void>(resolve => server.close(() => resolve()))
  rmSync(directory, { recursive: true, force: true })
  return { status, output, requests }
}

test('release probe preserves raw route JSON and reaches document and query embeddings', async () => {
  const manifest = join(process.cwd(), '../prototypes/ai-gateway-prototype/runtime.domestic.env')
  const oldProjection = spawnSync('bash', ['-c', 'set -a; source "$1"; set +a; EMBED_ROUTE="$AI_GATEWAY_EMBEDDING_ROUTES" node -e \'JSON.parse(process.env.EMBED_ROUTE)\'', '_', manifest], { encoding: 'utf8' })
  assert.equal(oldProjection.status, 1, 'the historical shell projection must reproduce the target failure')
  assert.match(oldProjection.stderr, /SyntaxError/)

  const result = await runReleaseProbe()
  assert.equal(result.status, 0, result.output)
  assert.deepEqual(result.requests.map(request => [request.model, request.dimension, request.text_type, request.input.length]), [
    ['grade8-math-embedding-v1', 1024, 'document', 2],
    ['grade8-math-embedding-v1', 1024, 'query', 1],
  ])
  assert.match(result.output, /embedding 文档\/查询探针通过/)
})

test('release probe blocks deployment when query embedding dimension is incomplete', async () => {
  const result = await runReleaseProbe(true)
  assert.equal(result.status, 1)
  assert.deepEqual(result.requests.map(request => request.text_type), ['document', 'query'])
  assert.match(result.output, /embedding 查询探针响应不完整/)
  assert.doesNotMatch(result.output, /英文朗读探针通过/)
})

test('release probe rejects a non-1024 grade-eight route before any embedding request', async () => {
  const result = await runReleaseProbe(false, 768)
  assert.equal(result.status, 1)
  assert.deepEqual(result.requests, [])
  assert.match(result.output, /八上数学 embedding 路由维度必须为 1024/)
})
