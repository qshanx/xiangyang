import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaTeacherTaskContentScopeValidator } from '../src/learning-core/teacher-task/adapters/prisma-teacher-task-content-scope-validator'
import { LearningCoreError } from '../src/learning-core/public/v1'

function createValidator(input: { allowed?: boolean; chapterDocumentId?: number; sectionDocumentId?: number } = {}) {
  const store = {
    knowledgeDocument: {
      findUnique: async () => ({ id: 382, knowledgeBaseId: 46, qualityStatus: 1 }),
    },
    knowledgeBase: {
      findUnique: async () => ({ id: 46, isActive: 1, parseStatus: 2, embeddingStatus: 2, totalChunks: 39 }),
    },
    documentOutline: {
      findUnique: async () => ({ id: 101, documentId: input.chapterDocumentId ?? 382 }),
    },
    documentSection: {
      findUnique: async () => ({
        id: 205,
        outline: { id: 101, documentId: input.sectionDocumentId ?? 382 },
      }),
    },
  }
  const access = { canAccess: async () => input.allowed ?? true }
  return new PrismaTeacherTaskContentScopeValidator(store as any, access as any)
}

test('teacher task scope validation accepts a ready textbook and its matching chapter section', async () => {
  await assert.doesNotReject(() => createValidator().validate({
    teacherRef: 'teacher:4',
    contentScope: {
      documentRef: 'document:382',
      chapterRef: 'document-outline:101',
      sectionRef: 'document-section:205',
    },
  }))
})

test('teacher task scope validation fails closed for ungranted content and cross-document sections', async () => {
  await assert.rejects(() => createValidator({ allowed: false }).validate({
    teacherRef: 'teacher:4',
    contentScope: { documentRef: 'document:382' },
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden')

  await assert.rejects(() => createValidator({ sectionDocumentId: 383 }).validate({
    teacherRef: 'teacher:4',
    contentScope: { documentRef: 'document:382', sectionRef: 'document-section:205' },
  }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
})
