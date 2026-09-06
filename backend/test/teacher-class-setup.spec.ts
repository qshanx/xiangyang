import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { TeacherClassSetupService } from '../src/teacher/teacher-class-setup.service'

test('教师新建班级时同时建立本人班主任关系', async () => {
  const writes: any[] = []
  const store: any = {
    user: { findFirst: async () => ({ id: 7 }) },
    grade: { findFirst: async () => ({ id: 3, name: '三年级' }) },
    class: {
      findFirst: async () => null,
      create: async (input: any) => { writes.push(input); return { id: 12, name: input.data.name, grade: { name: '三年级' } } },
    },
    classTeacher: { create: async (input: any) => writes.push(input) },
    $transaction: async (work: any) => work(store),
  }
  const service = new TeacherClassSetupService(store)

  assert.deepEqual(await service.createClass(7, { name: '三年级一班', gradeId: 3 }), {
    id: 12, name: '三年级一班', gradeName: '三年级', studentCount: 0,
  })
  assert.deepEqual(writes[1], { data: { classId: 12, teacherId: 7, role: 'head_teacher' } })
})

test('教师只能把已有学生拉入自己创建的班级', async () => {
  const writes: any[] = []
  const store: any = {
    classTeacher: { findFirst: async () => ({ id: 5 }) },
    user: { findMany: async () => [{ id: 21, name: '小林', username: 'student-lin', roles: [{ role: { name: 'student' } }] }] },
    classStudent: { upsert: async (input: any) => writes.push(input) },
  }
  const service = new TeacherClassSetupService(store)

  assert.deepEqual(await service.addStudents(7, 12, { studentIds: [21] }), { added: 1 })
  assert.deepEqual(writes[0], {
    where: { classId_studentId: { classId: 12, studentId: 21 } },
    update: { status: 1 },
    create: { classId: 12, studentId: 21, status: 1 },
  })
})
