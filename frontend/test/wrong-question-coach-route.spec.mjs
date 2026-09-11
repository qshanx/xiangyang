import assert from 'node:assert/strict'
import { test } from 'node:test'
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

// The two-column stage interaction is exercised by wrongbook-stage-entry.browser.mjs.
