import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { KnowledgeAdminController } from '../src/knowledge-admin/knowledge-admin.controller'

test('source-bundle textbook import creates the document before RAG compilation continues', async () => {
  const calls: any[] = []
  const source = { path: '/tmp/textbook.pdf', originalname: '高清教材.pdf', size: 1 }
  const bundles = {
    extractVerifiedTextbookSource: async (input: any) => { calls.push(['extract', input]); return source },
  }
  const prepared = { receipt: { commandRef: 'document-write:test', documentId: 42, status: 'accepted', duplicate: false, sourceHash: 'a'.repeat(64) }, candidate: {} }
  const verified = {
    prepare: async (input: any) => { calls.push(['prepare', input]); return prepared },
    compilePrepared: async (input: any) => { calls.push(['compile', input]); return { status: 'ready' } },
  }
  const controller = new KnowledgeAdminController({} as any, {} as any, undefined, undefined, undefined, verified as any, bundles as any)
  const manifest = { path: '/tmp/manifest.json', originalname: 'manifest.json', size: 1 } as Express.Multer.File

  const result = await controller.importVerifiedTextbookFromSourceBundle(58, 'curriculum-source-bundle:12345678-1234-1234-1234-123456789abc', manifest, { user: { id: 7 } })

  assert.deepEqual(result, { status: 'building', knowledgeBaseId: 58, bundleRef: 'curriculum-source-bundle:12345678-1234-1234-1234-123456789abc', documentId: 42 })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, [
    ['extract', { knowledgeBaseId: 58, bundleRef: 'curriculum-source-bundle:12345678-1234-1234-1234-123456789abc', manifestPath: '/tmp/manifest.json' }],
    ['prepare', { knowledgeBaseId: 58, actorId: 7, source, manifest }],
    ['compile', prepared],
  ])
})
