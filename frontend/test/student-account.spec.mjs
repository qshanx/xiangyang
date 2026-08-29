import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeStudentAccount } from '../src/modules/student-account.ts'

test('student account decoder accepts the safe own-account projection', () => {
  assert.deepEqual(decodeStudentAccount({
    username: 'student1',
    name: '小明',
    maskedPhone: '138****8000',
    accountStateVersion: 'A'.repeat(43),
    capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
    enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
  }), {
    username: 'student1',
    name: '小明',
    maskedPhone: '138****8000',
    accountStateVersion: 'A'.repeat(43),
    capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
    enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
  })
})

test('student account decoder accepts unavailable enrollment without a grade fallback', () => {
  assert.deepEqual(decodeStudentAccount({
    username: 'student1', name: '小明', maskedPhone: null, accountStateVersion: 'A'.repeat(43),
    capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
    enrollment: { status: 'unavailable', reasonCode: 'grade_reference_invalid', messageCode: 'student_enrollment_temporarily_unavailable', viewVersion: null },
  }).enrollment.status, 'unavailable')
})
