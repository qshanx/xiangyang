import test from 'node:test'
import assert from 'node:assert/strict'
import { coachConversationTitle, quotedFollowup } from '../src/utils/coachConversationPresentation.ts'

test('long first questions become a readable first-clause topic; short custom titles survive', () => {
  assert.equal(coachConversationTitle('请画出直角三角形 ABC，B 为直角，AB=3、BC=4，M 是 BC 的中点，连接 AM。'), '直角三角形 ABC')
  assert.equal(coachConversationTitle('我是初一学生，怎样概括一篇文章的中心思想？用三点简短说明，不出练习题。'), '怎样概括一篇文章的中心思想')
  assert.equal(coachConversationTitle('我的期末复习笔记'), '我的期末复习笔记')
  assert.equal(coachConversationTitle(''), '新对话')
})

test('quoted followup preserves selected text, bounds context and requests a concise explanation', () => {
  const prompt = quotedFollowup('直角对面的边是斜边。\nAC²=AB²+BC²')
  assert.match(prompt, /> 直角对面的边是斜边。\n> AC²=AB²\+BC²/)
  assert.match(prompt, /两三句话/)
  assert.ok(quotedFollowup('字'.repeat(1000)).length < 700)
})
