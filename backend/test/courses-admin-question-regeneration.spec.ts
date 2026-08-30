import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { CoursesAdminService } from '../src/courses-admin/courses-admin.service'

test('lesson regeneration only replaces its explicitly generated legacy questions', async () => {
  let deletedWhere: unknown
  let createdQuestion: any
  const service = new CoursesAdminService({
    chapter: {
      findUnique: async () => ({ id: 8, course: { id: 3, name: '数学', gradeId: 1, subjectId: 2 } }),
      update: async () => ({}),
    },
    questionBank: { findFirst: async () => ({ id: 11 }), update: async () => ({}) },
    question: {
      deleteMany: async ({ where }: any) => { deletedWhere = where; return { count: 0 } },
      create: async ({ data }: any) => { createdQuestion = data; return { id: 19 } },
      count: async () => 1,
    },
    questionOption: { createMany: async () => ({ count: 0 }) },
  } as any, {} as any, {} as any, {} as any)

  await service.saveLessonContentV2(8, { classExercises: [{ title: '题干', answer: 'A' }], homeworkQuestions: [] }, 7)

  assert.deepEqual(deletedWhere, { chapterId: 8, origin: 'generated', authoringState: null })
  assert.equal(createdQuestion.origin, 'generated')
})
