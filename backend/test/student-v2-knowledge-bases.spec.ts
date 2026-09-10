import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentV2Controller } from '../src/student-v2/student-v2.controller'

test('student V2 lists available textbooks through ContentCatalog', async () => {
  const controller = new StudentV2Controller(
    {} as any,
    {} as any,
    {
      listAvailable: async () => [{
        contentRef: 'knowledge-base:18',
        title: '七年级数学下册',
        description: '教材原文',
        subject: '数学',
        grade: '七年级',
        textbook: '人教版',
        version: '2026.1',
        availableDocumentCount: 2,
      }],
    } as any,
  )

  const result = await controller.getAvailableKnowledgeBases({ user: { id: 1, activeRole: 'student', roles: ['student'] } }, '数学', { subject: '数学' })

  assert.deepEqual(result, [{
    id: 18,
    name: '七年级数学下册',
    description: '教材原文',
    grade: '七年级',
    textbook: '人教版',
    version: '2026.1',
    availableDocs: 2,
    available: true,
  }])
})
