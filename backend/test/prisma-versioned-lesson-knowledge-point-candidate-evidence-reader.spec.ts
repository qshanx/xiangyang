import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaVersionedLessonKnowledgePointCandidateEvidenceReader } from '../src/courses-admin/prisma-versioned-lesson-knowledge-point-candidate-evidence-reader'

test('the candidate evidence reader returns only active section-bound lesson text with stable server-owned references', async () => {
  const queries: any[] = []
  const reader = new PrismaVersionedLessonKnowledgePointCandidateEvidenceReader({
    chapter: { findUnique: async () => ({ id: 31, type: 'lesson' }) },
    courseContentScopeBinding: { findMany: async () => [{
      documentVersion: { id: 459, versionRef: 'document-version:459:1', status: 'ready' },
      outlineVersion: { outlineRef: 'document-outline-version:document-version:459:1:3' },
      sectionVersion: { sectionRef: 'document-section-version:document-outline-version:document-version:459:1:3:1', pageNumber: 74 },
    }] },
    documentVersionContent: { findMany: async (query: any) => {
      queries.push(query)
      return [{ contentRef: 'document-content-version:document-version:459:1:74', content: '在直角三角形中，两条直角边的平方和等于斜边的平方。', pageNumber: 74 }]
    } },
  } as any)

  assert.deepEqual(await reader.read({ lessonRef: 'lesson:31' }), {
    status: 'ready',
    lessonRef: 'lesson:31',
    sections: [{
      sectionVersionRef: 'document-section-version:document-outline-version:document-version:459:1:3:1',
      sourceRefs: [
        'document-version:459:1',
        'document-outline-version:document-version:459:1:3',
        'document-section-version:document-outline-version:document-version:459:1:3:1',
        'document-content-version:document-version:459:1:74',
      ],
      excerpts: [{ excerptRef: 'document-content-version:document-version:459:1:74', text: '在直角三角形中，两条直角边的平方和等于斜边的平方。', pageNumber: 74 }],
    }],
  })
  assert.deepEqual(queries[0].where, { documentVersionId: 459, pageNumber: 74 })
})

test('a lesson without a section-level active binding cannot produce automatic knowledge-point candidates', async () => {
  const reader = new PrismaVersionedLessonKnowledgePointCandidateEvidenceReader({
    chapter: { findUnique: async () => ({ id: 31, type: 'lesson' }) },
    courseContentScopeBinding: { findMany: async () => [{
      documentVersion: { id: 459, versionRef: 'document-version:459:1', status: 'ready' },
      outlineVersion: { outlineRef: 'document-outline-version:document-version:459:1:3' },
      sectionVersion: null,
    }] },
    documentVersionContent: { findMany: async () => [] },
  } as any)

  assert.deepEqual(await reader.read({ lessonRef: 'lesson:31' }), { status: 'scope_invalid' })
})
