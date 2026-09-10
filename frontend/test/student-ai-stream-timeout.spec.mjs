import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')

test('student AI stream has a hard response deadline and always clears the pending placeholder', () => {
  assert.match(source, /import \{[^}]*reactive[^}]*\} from 'vue'/)
  assert.match(source, /const assistantMessage = reactive<Record<string, unknown>>\(\{/)
  assert.match(source, /content: sendingKbIds\.length \? '正在检索教材并生成回答…' : '正在生成回答…'/)
  assert.match(source, /responseDeadline = setTimeout\([\s\S]*}, 75000\)/)
  assert.match(source, /responseDeadline = setTimeout\([\s\S]*assistantMessage\.content = fullContent \?[^\n]+: '回答请求已超时，请重新提问。'[\s\S]*isLoading\.value = false/)
  assert.doesNotMatch(source, /await reader\.read\(\)[\s\S]{0,120}armSseTimeout\(\)/)
  assert.match(source, /catch \(err\) \{\s*if \(streamTimedOut\)/)
  assert.match(source, /clearResponseDeadline\(\)[\s\S]*falling back/)
  assert.match(source, /timeout: 60000/)
})
