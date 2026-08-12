import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { getStudentAccessibleKbIds } from '../src/student/student-kb-access'

test('student KB access combines direct, project and class grants without exposing other KBs', async () => {
  const prisma: any = {
    userRole: { findMany: async () => [] },
    knowledgeBasePermission: { findMany: async () => [{ knowledgeBaseId: 2 }] },
    projectStudent: { findMany: async () => [{ projectId: 10 }] },
    projectKnowledgeBase: {
      findMany: async ({ where }: any) => where.projectId.in.map((id: number) => ({ knowledgeBaseId: id === 10 ? 3 : 4 })),
    },
    classStudent: { findMany: async () => [{ classId: 20 }] },
    projectClass: { findMany: async () => [{ projectId: 11 }] },
  }

  const ids = await getStudentAccessibleKbIds(prisma, 8)

  assert.deepEqual([...ids].sort(), [2, 3, 4])
  assert.equal(ids.has(99), false)
})

test('role grants use the current user role IDs instead of a hard-coded student role', async () => {
  const prisma: any = {
    userRole: { findMany: async () => [{ roleId: 7, role: { name: 'student' } }] },
    knowledgeBasePermission: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where.OR[1], { grantType: 'role', grantId: { in: [7] } })
        return [{ knowledgeBaseId: 6 }]
      },
    },
    projectStudent: { findMany: async () => [] },
    classStudent: { findMany: async () => [] },
  }

  assert.deepEqual([...(await getStudentAccessibleKbIds(prisma, 8))], [6])
})
