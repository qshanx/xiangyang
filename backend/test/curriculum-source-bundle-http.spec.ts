import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { BadRequestException } from '@nestjs/common'
import { KnowledgeAdminController } from '../src/knowledge-admin/knowledge-admin.controller'

test('verified textbook HTTP import delegates uploaded source, manifest and authenticated actor', async () => {
  const calls: unknown[] = []
  const verified = { import: async (input: unknown) => { calls.push(input); return { status: 'ready' } } }
  const controller = new KnowledgeAdminController({} as any, {} as any, undefined, undefined, undefined, verified as any)
  const source = { path: '/tmp/textbook.pdf', originalname: 'textbook.pdf', size: 1 } as Express.Multer.File
  const manifest = { path: '/tmp/manifest.json', originalname: 'manifest.json', size: 1 } as Express.Multer.File
  assert.deepEqual(await controller.importVerifiedTextbook(58, { source: [source], manifest: [manifest] }, { user: { id: 7 } }), { status: 'ready' })
  assert.deepEqual(calls, [{ knowledgeBaseId: 58, actorId: 7, source, manifest }])
  assert.throws(() => controller.importVerifiedTextbook(58, { source: [source] }, { user: { id: 7 } }), BadRequestException)
  assert.equal(calls.length, 1)
})
