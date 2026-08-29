import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentSelfAccountController } from '../src/student/student-self-account.controller'

test('student account GET returns the student-only safe self projection', async () => {
  const expected = {
    username: 'student1',
    name: '小明',
    maskedPhone: '138****8000',
    enrollment: { status: 'available' as const, gradeName: '初二', schoolName: '向阳中学' },
  }
  let actor: unknown
  const controller = new StudentSelfAccountController({
    readStudentSelfAccount: async (receivedActor) => { actor = receivedActor; return expected },
  } as any)

  assert.deepEqual(await controller.read({ user: { id: 7 }, ip: '127.0.0.1', headers: {} }, {}), expected)
  assert.deepEqual(actor, { userId: 7, activeRole: 'student' })
})
