import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeStudentAccount } from '../src/modules/student-account.ts'

test('student account decoder accepts the safe own-account projection', () => {
  assert.deepEqual(decodeStudentAccount({
    username: 'student1',
    name: '小明',
    maskedPhone: '138****8000',
    enrollment: { status: 'available', gradeName: '初二', schoolName: '向阳中学' },
  }), {
    username: 'student1',
    name: '小明',
    maskedPhone: '138****8000',
    enrollment: { status: 'available', gradeName: '初二', schoolName: '向阳中学' },
  })
})
