import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common'
import { KnowledgeAdminController } from '../src/knowledge-admin/knowledge-admin.controller'

function controller(reader: any) {
  return new KnowledgeAdminController({} as any, reader)
}

const request = { user: { id: 17, activeRole: 'admin_super', permissions: ['knowledge_base:view'] } }

test('version HTTP endpoints pass only normalized request context and never calculate a diff in the controller', async () => {
  const calls: any[] = []
  const reader = {
    listVersions: async (input: any) => { calls.push(['versions', input]); return { items: [], nextCursor: null } },
    listOutline: async (input: any) => { calls.push(['outline', input]); return { items: [], nextCursor: null } },
    compareReadyVersions: async (input: any) => { calls.push(['compare', input]); return { leftVersionRef: input.leftVersionRef, rightVersionRef: input.rightVersionRef } },
  }
  const sut = controller(reader)

  await sut.listDocumentVersions('9', 'opaque', '20', request)
  await sut.listDocumentVersionOutline('9', 'document-version:9:2', undefined, '2', request)
  await sut.compareDocumentVersions('9', 'document-version:9:2', 'document-version:9:1', request)

  assert.deepEqual(calls, [
    ['versions', { actorId: 'user:17', activeRole: 'admin_super', documentId: 9, cursor: 'opaque', limit: 20 }],
    ['outline', { actorId: 'user:17', activeRole: 'admin_super', documentId: 9, versionRef: 'document-version:9:2', cursor: undefined, limit: 2 }],
    ['compare', { actorId: 'user:17', activeRole: 'admin_super', documentId: 9, leftVersionRef: 'document-version:9:2', rightVersionRef: 'document-version:9:1' }],
  ])
})

test('version HTTP endpoints fail malformed route/query values before reader access', async () => {
  let reads = 0
  const sut = controller({
    listVersions: async () => { reads += 1 }, listOutline: async () => { reads += 1 }, compareReadyVersions: async () => { reads += 1 },
  })
  assert.throws(() => sut.listDocumentVersions('nope', undefined, '20', request), BadRequestException)
  assert.throws(() => sut.listDocumentVersions('9', ['cursor'] as any, '20', request), BadRequestException)
  assert.throws(() => sut.listDocumentVersions('9', undefined, '101', request), BadRequestException)
  assert.throws(() => sut.listDocumentVersions('9', undefined, '20', { ...request, query: { unexpected: '1' } }), BadRequestException)
  assert.throws(() => sut.listDocumentVersionOutline('9', 'wrong', undefined, '20', request), BadRequestException)
  assert.throws(() => sut.listDocumentVersionOutline('9', 'document-version:9007199254740992:1', undefined, '20', request), BadRequestException)
  assert.throws(() => sut.compareDocumentVersions('9', 'document-version:9:1', 'document-version:10:1', request), ConflictException)
  assert.equal(reads, 0)
})

test('version HTTP endpoints require the existing authenticated admin context', async () => {
  const sut = controller({ listVersions: async () => ({ items: [], nextCursor: null }) })
  assert.throws(() => sut.listDocumentVersions('9', undefined, '20', { user: { id: 0 } }), ForbiddenException)
  assert.throws(() => sut.listDocumentVersions('9', undefined, '20', { user: { id: 17, permissions: ['knowledge_base:view'] } }), ForbiddenException)
})
