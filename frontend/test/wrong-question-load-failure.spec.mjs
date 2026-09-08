import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wrongQuestionLoadFailure } from '../src/modules/wrong-question-load-failure.ts'

test('登录失效、不可访问和无效链接有可执行的恢复入口', () => {
  assert.equal(wrongQuestionLoadFailure({response:{status:401}}).action, 'login')
  for (const status of [403,404]) {
    const result=wrongQuestionLoadFailure({response:{status,data:{message:'private student details'}}})
    assert.equal(result.action,'back')
    assert.doesNotMatch(result.message,/private/)
  }
  assert.equal(wrongQuestionLoadFailure(new Error('invalid_id')).action,'back')
})
test('暂时错误可重试，并区分服务错误、连接失败与无效数据', () => {
  assert.match(wrongQuestionLoadFailure({response:{status:503}}).message,/服务暂时不可用/)
  assert.match(wrongQuestionLoadFailure({code:'ECONNABORTED'}).message,/检查网络/)
  assert.match(wrongQuestionLoadFailure(new Error('invalid_response')).message,/返回异常/)
  for (const error of [null,{response:{status:429}},{response:{status:500}},new Error('invalid_response')]) assert.equal(wrongQuestionLoadFailure(error).action,'retry')
})
