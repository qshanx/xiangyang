import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Service } from '../src/student-v2/student-v2.service'

test('student V2 hides parsed textbooks until semantic vectors are ready', async () => {
  const prisma: any = {
    subject: { findFirst: async () => ({ id: 2, name: '数学' }) },
    userRole: {
      findMany: async () => [{ roleId: 1, role: { name: 'admin_super' } }],
    },
    knowledgeBase: {
      findMany: async ({ where }: any) => {
        if (Object.keys(where).length === 1 && where.isActive === 1) return [{ id: 1 }]
        assert.equal(where.embeddingStatus, 2)
        return []
      },
    },
  }
  const service = new StudentV2Service(prisma, {} as any, {} as any, {} as any, {} as any)

  const result = await service.getAvailableKnowledgeBases(1, '数学')

  assert.deepEqual(result, [])
})
