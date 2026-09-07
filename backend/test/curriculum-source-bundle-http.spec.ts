import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { KnowledgeAdminController } from '../src/knowledge-admin/knowledge-admin.controller'

test('source-bundle textbook import returns immediately while extraction and RAG compilation continue', async () => {
  const calls: any[] = []
  const source = { path: '/tmp/textbook.pdf', originalname: '高清教材.pdf', size: 1 }
  const bundles = {
    extractVerifiedTextbookSource: async (input: any) => { calls.push(['extract', input]); return source },
  }
  const verified = {
    import: async (input: any) => { calls.push(['import', input]); return { status: 'ready' } },
  }
  const controller = new KnowledgeAdminController({} as any, {} as any, undefined, undefined, undefined, verified as any, bundles as any)
  const manifest = { path: '/tmp/manifest.json', originalname: 'manifest.json', size: 1 } as Express.Multer.File

  const result = controller.importVerifiedTextbookFromSourceBundle(58, 'curriculum-source-bundle:12345678-1234-1234-1234-123456789abc', manifest, { user: { id: 7 } })

  assert.deepEqual(result, { status: 'building', knowledgeBaseId: 58, bundleRef: 'curriculum-source-bundle:12345678-1234-1234-1234-123456789abc' })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, [
    ['extract', { knowledgeBaseId: 58, bundleRef: 'curriculum-source-bundle:12345678-1234-1234-1234-123456789abc', manifestPath: '/tmp/manifest.json' }],
    ['import', { knowledgeBaseId: 58, actorId: 7, source, manifest }],
  ])
})
