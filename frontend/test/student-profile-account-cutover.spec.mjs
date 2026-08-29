import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'

const profilePath = resolve(import.meta.dirname, '..', 'src/views/student/Profile.vue')
const profileSource = readFileSync(profilePath, 'utf8')
const aiTeacherSource = readFileSync(resolve(import.meta.dirname, '..', 'src/views/student/AiTeacher.vue'), 'utf8')

test('student profile does not derive account facts from dashboard, analysis, or wrong-question arrays', () => {
  for (const legacyRead of ['getStudentDashboard', 'getStudyAnalysis', 'getWrongQuestions', 'toWrongQuestionView', 'student-stats']) {
    if (profileSource.includes(legacyRead)) throw new Error(`legacy account fact read remains: ${legacyRead}`)
  }
  if (!profileSource.includes('getStudentAccount') || !profileSource.includes('decodeStudentAccount')) {
    throw new Error('profile must consume the canonical student account projection')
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
