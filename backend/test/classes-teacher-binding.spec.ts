import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { BadRequestException } from '@nestjs/common'
import { ClassesService } from '../src/classes/classes.service'

const baseStore = () => ({
  class: { findUnique: async () => ({ id: 8, status: 1 }) },
  user: { findFirst: async () => ({ id: 21 }) },
  subject: { findFirst: async () => ({ id: 3 }), findMany: async () => [{ id: 3, name: '数学' }] },
  classTeacher: {
    upsert: async () => ({ teacherId: 21, role: 'head_teacher', subjectId: null }),
    findUnique: async () => ({ id: 12 }),
    delete: async () => ({ id: 12 }),
    findMany: async () => [],
  },
})

test('class teacher binding only grants an active teacher and writes the class_teachers authority', async () => {
  const store: any = baseStore()
  const writes: any[] = []
  store.classTeacher.upsert = async (input: any) => {
    writes.push(input)
    return { teacherId: 21, role: input.create.role, subjectId: input.create.subjectId }
  }
  const service = new ClassesService(store as any)

  assert.deepEqual(await service.bindTeacher(8, { teacherId: 21, role: 'head_teacher' }), {
    message: '教师已分配', teacherId: 21, role: 'head_teacher', subjectId: null,
  })
  assert.deepEqual(writes[0], {
    where: { classId_teacherId: { classId: 8, teacherId: 21 } },
    update: { role: 'head_teacher', subjectId: null },
    create: { classId: 8, teacherId: 21, role: 'head_teacher', subjectId: null },
    select: { teacherId: true, role: true, subjectId: true },
  })
})

test('subject teacher must select an active subject, and disabled classes reject a grant', async () => {
  const missingSubject = new ClassesService(baseStore() as any)
  await assert.rejects(
    () => missingSubject.bindTeacher(8, { teacherId: 21, role: 'subject' }),
    error => error instanceof BadRequestException && error.message === '任课老师必须选择学科',
  )

  const disabled: any = baseStore()
  disabled.class.findUnique = async () => ({ id: 8, status: 0 })
  const disabledService = new ClassesService(disabled as any)
  await assert.rejects(
    () => disabledService.bindTeacher(8, { teacherId: 21, role: 'head_teacher' }),
    error => error instanceof BadRequestException && error.message === '班级已禁用，不能分配教师',
  )
})

test('teacher candidates only query active teacher accounts and active subjects', async () => {
  const store: any = baseStore()
  const userQueries: any[] = []
  const subjectQueries: any[] = []
  store.user.findMany = async (input: any) => { userQueries.push(input); return [{ id: 21, name: '王老师', username: 'teacher-wang' }] }
  store.subject.findMany = async (input: any) => { subjectQueries.push(input); return [{ id: 3, name: '数学' }] }
  const service = new ClassesService(store as any)
  assert.deepEqual(await service.getTeacherCandidates(8), {
    teachers: [{ id: 21, displayName: '王老师', username: 'teacher-wang' }],
    subjects: [{ id: 3, name: '数学' }],
  })
  assert.deepEqual(userQueries[0].where, { status: 1, roles: { some: { role: { name: 'teacher' } } } })
  assert.deepEqual(subjectQueries[0].where, { isActive: 1 })
})
