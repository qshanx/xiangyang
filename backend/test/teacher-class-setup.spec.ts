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
  assert.equal(writes[0].data.teachingOwnerId, 7)
  assert.deepEqual(writes[1], { data: { classId: 12, teacherId: 7, role: 'head_teacher' } })
})

test('教师只在其负责的启用班级加入有效学生，重复请求不新增成员', async () => {
  const classLookup: any[] = []
  const memberships: Array<{ classId: number; studentId: number; status: number }> = []
  const store: any = {
    classTeacher: {
      findFirst: async (args: any) => {
        classLookup.push(args.where)
        return args.where.teacherId === 7 && args.where.classId === 12 ? { id: 5 } : null
      },
    },
    user: { count: async () => 1 },
    classStudent: {
      createMany: async ({ data, skipDuplicates }: any) => {
        assert.equal(skipDuplicates, true)
        const newRows = data.filter((row: typeof memberships[number]) => !memberships.some(existing =>
          existing.classId === row.classId && existing.studentId === row.studentId))
        memberships.push(...newRows)
        return { count: newRows.length }
      },
      updateMany: async () => ({ count: 0 }),
    },
    $queryRaw: async () => [],
    $transaction: async (work: any) => work(store),
  }
  const service = new TeacherClassSetupService(store)

  assert.deepEqual(await service.addStudents(7, 12, { studentIds: [21, 21] }), { added: 1 })
  await assert.rejects(service.addStudents(8, 12, { studentIds: [21] }), /只能管理自己负责且启用的班级/)
  assert.deepEqual(await service.addStudents(7, 12, { studentIds: [21] }), { added: 0 })
  assert.deepEqual(classLookup[0].class, { status: 1, OR: [{ teachingOwnerId: 7 }, { teachingOwnerId: null }] })
  assert.deepEqual(memberships, [{ classId: 12, studentId: 21, status: 1 }])
})
