import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { getStudentAccessibleKbIds } from '../src/student/student-kb-access'

test('students can read every active textbook without project or permission grants', async () => {
  const prisma: any = {
    knowledgeBase: { findMany: async () => [{ id: 2 }, { id: 3 }, { id: 4 }] },
  }

  const ids = await getStudentAccessibleKbIds(prisma, 8)

  assert.deepEqual([...ids].sort(), [2, 3, 4])
  assert.equal(ids.has(99), false)
})

test('inactive textbooks are never exposed to students', async () => {
  const prisma: any = {
    knowledgeBase: { findMany: async () => [{ id: 6 }] },
  }

  assert.deepEqual([...(await getStudentAccessibleKbIds(prisma, 8))], [6])
})
