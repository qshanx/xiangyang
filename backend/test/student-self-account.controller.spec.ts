import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentSelfAccountController } from '../src/student/student-self-account.controller'

test('student account GET returns the student-only safe self projection', async () => {
  const expected = {
    username: 'student1',
    name: '小明',
    maskedPhone: '138****8000',
    createdAt: '2026-08-01T00:00:00.000Z',
    accountStateVersion: 'A'.repeat(43),
    capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
    enrollment: { status: 'available' as const, gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
  }
  let actor: unknown
  const headers: Array<[string, string]> = []
  const controller = new StudentSelfAccountController({
    readStudentSelfAccount: async (receivedActor) => { actor = receivedActor; return expected },
  } as any)

  assert.deepEqual(await controller.read({ user: { id: 7 }, ip: '127.0.0.1', headers: {} }, {}, { setHeader: (name, value) => headers.push([name, value]) }), expected)
  assert.deepEqual(actor, { userId: 7, activeRole: 'student' })
  assert.deepEqual(headers, [['Cache-Control', 'private, no-store']])
})
