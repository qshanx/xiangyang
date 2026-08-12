import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import {
  buildStudentGreetingReply,
  isStudentGreeting,
} from '../src/student/student-greeting'

test('识别纯问候，但不把带教材问题的内容误判为问候', () => {
  for (const input of ['你好', '您好！', '老师好', 'Seven老师好', 'Hi', 'Hello']) {
    assert.equal(isStudentGreeting(input), true, input)
  }

  for (const input of ['你好，解释一下《背影》', '第六章讲了什么', '古诗有哪些']) {
    assert.equal(isStudentGreeting(input), false, input)
  }
})

test('纯问候返回可继续提问的本地欢迎语', () => {
  const reply = buildStudentGreetingReply()

  assert.match(reply, /Seven老师/)
  assert.match(reply, /教材|知识点|练习题/)
  assert.doesNotMatch(reply, /无法回答/)
})
