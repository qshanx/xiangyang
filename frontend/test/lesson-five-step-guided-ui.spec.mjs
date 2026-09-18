import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/views/student/LessonFiveStep.vue', import.meta.url), 'utf8')

test('五步学习引导首屏只保留当前问题、按需讲解和一个回答入口', () => {
  assert.match(source, /<div class="fs-thread-head"><span>\{\{ currentGuidedRelation\.name \}\}<\/span><small>/)
  assert.match(source, /<summary>看讲解<\/summary>/)
  assert.match(source, /<button class="fs-help-button"[^>]*>不会<\/button>/)
  assert.match(source, /placeholder="输入你的想法…"/)
  assert.doesNotMatch(source, /一步一步聊明白/)
  assert.doesNotMatch(source, /卡住了？先看讲解和例子/)
  assert.doesNotMatch(source, /说说你的想法/)
  assert.doesNotMatch(source, /回车发送 · Shift \+ 回车换行<\/p>/)
})
