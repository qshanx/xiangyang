import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { wrongQuestionCoachRoute } from '../src/modules/wrong-question-coach-route.ts'

test('确认上传后，不论题目 ID 是 JSON number 还是数字字符串，都进入指定的错题辅导路由', () => {
  const destination = { name: 'StudentWrongQuestionCoach', params: { id: '12' } }
  assert.deepEqual(wrongQuestionCoachRoute(12), destination)
  assert.deepEqual(wrongQuestionCoachRoute('12'), destination)
})

test('确认响应缺少有效题目 ID 时，不能导航到不确定的辅导页面', () => {
  assert.equal(wrongQuestionCoachRoute(0), null)
  assert.equal(wrongQuestionCoachRoute('12.5'), null)
  assert.equal(wrongQuestionCoachRoute('wrong-question:12'), null)
})

const coachView = readFileSync(new URL('../src/views/student/WrongQuestionCoach.vue', import.meta.url), 'utf8')

test('错题辅导首屏保留对话入口、可折叠历史和下一步引导', () => {
  assert.match(coachView, /class="dialogue-header"/)
  assert.match(coachView, /class="conversation-history"/)
  assert.match(coachView, /class="next-panel"/)
  assert.match(coachView, /展开完整讲解/)
  assert.match(coachView, /上传解题图片/)
})
