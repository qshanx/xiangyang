import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { importFromSourceBundle, readPackage } from '../import-verified-textbook-from-source-bundle.mjs'

async function fixture({ sourceSha256 = 'a'.repeat(64) } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'verified-textbook-source-bundle-'))
  const manifest = {
    schemaVersion: 1,
    source: { sha256: 'a'.repeat(64), pageCount: 1, grade: 7, subject: 'math', volume: 'upper' },
    review: { status: 'approved', checkedPageNumbers: [1], failedPageNumbers: [] },
    pages: [{ pageNumber: 1, text: '教材原文' }],
  }
  const bookPackage = { schemaVersion: 'xiangyang.textbook-knowledge-package/v2' }
  const questionCards = { schemaVersion: 'xiangyang.textbook-question-cards/v2', sourceSha256, cards: [] }
  await Promise.all([
    writeFile(join(directory, 'import-manifest.json'), JSON.stringify(manifest)),
    writeFile(join(directory, 'book-package.v2.json'), JSON.stringify(bookPackage)),
    writeFile(join(directory, 'question-cards.v2.json'), JSON.stringify(questionCards)),
  ])
  return directory
}

test('提交三个结构化 JSON，保留目标、归档来源与服务端回执', async () => {
  const packageDir = await fixture()
  let request
  const result = await importFromSourceBundle({
    baseUrl: 'https://xiangyang.example', knowledgeBaseId: 63, sourceKnowledgeBaseId: 51,
    bundleRef: 'curriculum-source-bundle:fixture', packageDir, timeoutMs: 10_000,
  }, {
    token: 'synthetic-token',
    fetchImpl: async (url, options) => {
      request = { url: String(url), options }
      return new Response(JSON.stringify({ code: 201, data: {
        status: 'building', knowledgeBaseId: 63, bundleRef: 'curriculum-source-bundle:fixture', documentId: 392,
      } }), { status: 201, headers: { 'content-type': 'application/json' } })
    },
  })
  assert.equal(request.url, 'https://xiangyang.example/api/knowledge-admin/63/source-bundles/curriculum-source-bundle%3Afixture/verified-textbook-import')
  assert.equal(request.options.headers.authorization, 'Bearer synthetic-token')
  assert.equal(request.options.body.get('sourceKnowledgeBaseId'), '51')
  for (const name of ['manifest', 'bookPackage', 'questionCards']) assert.ok(request.options.body.get(name) instanceof Blob)
  assert.deepEqual(result.receipt, { status: 'building', knowledgeBaseId: 63, bundleRef: 'curriculum-source-bundle:fixture', documentId: 392 })
  assert.equal(result.package.pages, 1)
})

test('题卡指向不同原书时，本地校验失败且不会请求服务器', async () => {
  const packageDir = await fixture({ sourceSha256: 'b'.repeat(64) })
  await assert.rejects(() => readPackage(packageDir), /来源不一致/)
})
