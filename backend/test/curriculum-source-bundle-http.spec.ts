import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { BadRequestException } from '@nestjs/common'
import { INTERCEPTORS_METADATA } from '@nestjs/common/constants'
import { KnowledgeAdminController, verifiedTextbookStorage } from '../src/knowledge-admin/knowledge-admin.controller'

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

test('teacher-reviewable textbook HTTP import preserves the narrow import mode', async () => {
  const calls: unknown[] = []
  const verified = { importTeacherReviewable: async (input: unknown) => { calls.push(input); return { status: 'ready' } } }
  const controller = new KnowledgeAdminController({} as any, {} as any, undefined, undefined, undefined, verified as any)
  const source = { path: '/tmp/textbook.pdf', originalname: 'textbook.pdf', size: 1 } as Express.Multer.File
  const manifest = { path: '/tmp/manifest.json', originalname: 'manifest.json', size: 1 } as Express.Multer.File
  assert.deepEqual(await controller.importVerifiedTextbook(70, { source: [source], manifest: [manifest] }, { user: { id: 7, permissions: ['course:edit'] }, body: { reviewMode: 'teacher_reviewable' } }), { status: 'ready' })
  assert.deepEqual(calls, [{ knowledgeBaseId: 70, actorId: 7, source, manifest }])
})

test('verified textbook RAG-only HTTP import delegates only the reviewed manifest and authenticated actor', async () => {
  const calls: unknown[] = []
  const verified = { importRagOnly: async (input: unknown) => { calls.push(input); return { status: 'ready', ragOnly: true } } }
  const controller = new KnowledgeAdminController({} as any, {} as any, undefined, undefined, undefined, verified as any)
  const manifest = { path: '/tmp/manifest.json', originalname: 'manifest.json', size: 1 } as Express.Multer.File
  assert.deepEqual(await controller.importVerifiedTextbookRag(62, manifest, { user: { id: 7 } }), { status: 'ready', ragOnly: true })
  assert.deepEqual(calls, [{ knowledgeBaseId: 62, actorId: 7, manifest }])
  assert.throws(() => controller.importVerifiedTextbookRag(62, undefined as any, { user: { id: 7 } }), BadRequestException)
})

test('verified textbook upload stores files under the configured versioned incoming root', async () => {
  const previousIncomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  const incomingRoot = mkdtempSync(join(tmpdir(), 'verified-textbook-incoming-'))
  await new Promise<void>((resolve, reject) => {
    try {
      const storage = verifiedTextbookStorage()
      process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = incomingRoot
      ;(storage as any).getDestination({}, {}, (error: Error | null, destination: string) => {
        if (error) return reject(error)
        assert.equal(destination, join(incomingRoot, 'verified_textbook'))
        resolve()
      })
    } catch (error) { reject(error) }
  }).finally(() => {
    if (previousIncomingRoot === undefined) delete process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
    else process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = previousIncomingRoot
    rmSync(incomingRoot, { recursive: true, force: true })
  })
})
