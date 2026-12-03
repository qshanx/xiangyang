import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaContentAccessAdapter } from '../src/learning-core/content/adapters/prisma-content-access'
import { PrismaContentCatalog } from '../src/learning-core/content/adapters/prisma-content-catalog'

test('a new student sees every ready active textbook without a course binding', async () => {
  const readyTextbook = {
    id: 46,
    name: '八年级上册数学',
    description: '鲁教版教材资料',
    version: '2026.1',
    sortOrder: 1,
    grade: { name: '八年级' },
    subject: { id: 2, name: '数学' },
    textbook: { name: '鲁教版八年级上册' },
    _count: { documents: 1 },
  }
  const store: any = {
    subject: { findFirst: async () => ({ id: 2, name: '数学' }) },
    knowledgeBase: {
      findMany: async (query: any) => query.where?.id === 46 ? [{ id: 46 }] : [readyTextbook],
    },
    userRole: { findMany: async () => assert.fail('student access must not depend on role grants') },
    knowledgeBasePermission: { findMany: async () => assert.fail('student access must not depend on direct permissions') },
  }
  const state = { isTextbook: true, isPublished: true, studentUsable: true, indexMode: 'versioned_vector' as const, availableDocumentCount: 1,
    documentStats: { total: 1, pass: 1, warn: 0, fail: 0, unassessed: 0 }, chunkStats: { total: 10 } }
  const catalog = new PrismaContentCatalog(store, new PrismaContentAccessAdapter(store), undefined, undefined,
    undefined, undefined, undefined, undefined, { read: async () => new Map([[46, state]]) })

  assert.deepEqual(await catalog.listAvailable({ requesterRef: 'student:9001', subject: '数学' }), [{
    contentRef: 'knowledge-base:46',
    title: '八年级上册数学',
    description: '鲁教版教材资料',
    subject: '数学',
    grade: '八年级',
    textbook: '鲁教版八年级上册',
    version: '2026.1',
    ...state,
  }])
})
