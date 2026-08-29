import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const root = resolve(import.meta.dirname, '..')
const profileSource = readFileSync(resolve(root, 'src/views/student/Profile.vue'), 'utf8')
const accountModuleSource = readFileSync(resolve(root, 'src/modules/student-account.ts'), 'utf8')
const studentApiSource = readFileSync(resolve(root, 'src/api/student.ts'), 'utf8')
const aiTeacherSource = readFileSync(resolve(root, 'src/views/student/AiTeacher.vue'), 'utf8')

test('student profile consumes the canonical account resource and has no legacy learning facts', () => {
  for (const legacyRead of ['getStudentDashboard', 'getStudyAnalysis', 'getWrongQuestions', 'toWrongQuestionView', 'student-stats', 'learningGoal']) {
    if (profileSource.includes(legacyRead)) throw new Error(`legacy account fact read remains: ${legacyRead}`)
  }
  for (const required of ['createStudentAccountResource', '注册日期', '学籍资料尚未建立', '学籍资料暂时不可用', 'authStore.logout()', '学习画像 / 报告']) {
    if (!profileSource.includes(required)) throw new Error(`required canonical account behavior is absent: ${required}`)
  }
})

test('student account client uses only canonical read, CAS update and password routes', () => {
  for (const required of ["'/student/account'", "request.patch('/student/account'", "'/student/account/password'", "'Idempotency-Key'"]) {
    if (!studentApiSource.includes(required)) throw new Error(`canonical request is absent: ${required}`)
  }
  for (const legacy of ["'/student/profile'", "'/student/change-password'", "'/student/grades'"]) {
    if (studentApiSource.includes(legacy)) throw new Error(`legacy account endpoint remains exported: ${legacy}`)
  }
})

test('student account module requires createdAt and separate account/enrollment versions for stale reads', () => {
  for (const required of ['createdAt', 'observedAccountStateVersion', 'observedEnrollmentViewVersion', 'pendingNameUpdate']) {
    if (!accountModuleSource.includes(required)) throw new Error(`account safety guard is absent: ${required}`)
  }
})

test('student AI entry reads grade only from the canonical student account projection', () => {
  for (const legacyRead of ['getStudentProfile', 'gradeMap', "'五年级'"]) {
    if (aiTeacherSource.includes(legacyRead)) throw new Error(`legacy grade fallback remains: ${legacyRead}`)
  }
  if (!aiTeacherSource.includes('getStudentAccount') || !aiTeacherSource.includes('decodeStudentAccount')) {
    throw new Error('AI entry must consume the canonical student account projection')
  }
})
