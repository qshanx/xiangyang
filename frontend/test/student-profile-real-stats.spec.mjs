import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { toWrongQuestionView } from '../src/modules/wrong-question-correction.ts'

const profileSource = readFileSync(
  new URL('../src/views/student/Profile.vue', import.meta.url),
  'utf8',
)

test('修改密码成功后通过认证 store 注销整个会话', () => {
  assert.match(profileSource, /import \{ useAuthStore \} from '@\/stores\/auth'/)
  assert.match(profileSource, /const authStore = useAuthStore\(\)/)
  assert.match(profileSource, /setTimeout\(\(\) => \{\s*authStore\.logout\(\)\s*router\.push\('\/login'\)/)
  assert.doesNotMatch(profileSource, /localStorage\.removeItem/)
})

test('三张个人中心统计卡分别读取权威投影，并在各自读取失败或畸形时关闭为横线', () => {
  assert.match(profileSource, /学习天数/)
  assert.match(profileSource, /完成课时/)
  assert.match(profileSource, /待复习/)
  assert.match(profileSource, /getStudentDashboard\(\)/)
  assert.match(profileSource, /getStudyAnalysis\(\)/)
  assert.match(profileSource, /getWrongQuestions\(\)/)
  assert.match(profileSource, /dashboard\.value\?\.data\?\.summary\?\.streakDays/)
  assert.match(profileSource, /analysis\.value\?\.data\?\.stats\?\.lessonCount/)
  assert.match(profileSource, /items\.map\(toWrongQuestionView\)\.filter\(w => !w\.isResolved\)\.length/)
  assert.match(profileSource, /async function loadStats\(\) \{\s*stats\.streakDays = null\s*stats\.completedLessons = null\s*stats\.wrongCount = null/)
  assert.match(profileSource, /const streakDays = computed\(\(\) => stats\.streakDays \?\? '—'\)/)
  assert.match(profileSource, /const completedLessons = computed\(\(\) => stats\.completedLessons \?\? '—'\)/)
  assert.match(profileSource, /const wrongCount = computed\(\(\) => stats\.wrongCount \?\? '—'\)/)
})

test('待复习统计只接受 canonical resolved，任一畸形错题都会拒绝整张卡的数据', () => {
  assert.equal(toWrongQuestionView({ id: 1, resolved: false, isMastered: 1 }).isResolved, false)
  assert.equal(toWrongQuestionView({ id: 2, resolved: true, isMastered: 0 }).isResolved, true)

  for (const malformed of [
    { id: 3, isMastered: 0 },
    { id: 4, resolved: 'false', isMastered: 0 },
  ]) {
    assert.throws(() => toWrongQuestionView(malformed), /wrong_question_invalid_response/)
  }

  assert.match(profileSource, /try \{\s*stats\.wrongCount = items\.map\(toWrongQuestionView\)/)
  assert.match(profileSource, /catch \{ \/\* 响应形状不合法，保持 '—' \*\/ \}/)
})
