import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaVersionedLessonEvidenceReader } from '../src/learning-core/content/adapters/prisma-versioned-lesson-evidence-reader'

function harness() {
  const contentQueries: any[] = []
  const reader = new PrismaVersionedLessonEvidenceReader({
    knowledgePoint: { findUnique: async () => ({ id: 801, chapterId: 31 }) },
    courseContentScopeBinding: {
      findMany: async () => [{
        documentVersion: { id: 101, versionRef: 'document-version:459:1', status: 'ready' },
        outlineVersion: { outlineRef: 'document-outline-version:document-version:459:1:3', pageStart: 74, pageEnd: 90 },
        sectionVersion: { sectionRef: 'document-section-version:document-outline-version:document-version:459:1:3:1', pageNumber: 74 },
      }],
    },
    documentVersionContent: {
      findMany: async (query: any) => {
        contentQueries.push(query)
        return [{ contentRef: 'document-content-version:document-version:459:1:74', content: '在直角三角形中，两条直角边的平方和等于斜边的平方。', pageNumber: 74 }]
      },
    },
  } as any)
  return { reader, contentQueries }
}

test('the versioned reader returns only the active lesson binding and its section page as grounded evidence', async () => {
  const f = harness()
  const result = await f.reader.read({ lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801' })

  assert.deepEqual(result, {
    status: 'ready', lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801',
    sourceRefs: [
      'document-version:459:1',
      'document-outline-version:document-version:459:1:3',
      'document-section-version:document-outline-version:document-version:459:1:3:1',
      'document-content-version:document-version:459:1:74',
    ],
    excerpts: [{ excerptRef: 'document-content-version:document-version:459:1:74', text: '在直角三角形中，两条直角边的平方和等于斜边的平方。', pageNumber: 74 }],
  })
  assert.deepEqual(f.contentQueries[0].where, { documentVersionId: 101, pageNumber: 74 })
})

test('the reader rejects a knowledge point from another lesson before it reads any binding or textbook content', async () => {
  let bindingReads = 0
  const reader = new PrismaVersionedLessonEvidenceReader({
    knowledgePoint: { findUnique: async () => ({ id: 801, chapterId: 99 }) },
    courseContentScopeBinding: { findMany: async () => { bindingReads += 1; return [] } },
    documentVersionContent: { findMany: async () => [] },
  } as any)

  assert.deepEqual(await reader.read({ lessonRef: 'lesson:31', knowledgePointRef: 'knowledge-point:801' }), { status: 'scope_invalid' })
  assert.equal(bindingReads, 0)
})
