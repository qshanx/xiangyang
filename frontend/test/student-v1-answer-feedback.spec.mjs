import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
const v2Source = readFileSync(new URL('../src/views/student/AiTeacherV2.vue', import.meta.url), 'utf8')

test('V1 AI 教练仅对具有 canonical answerRef 的 assistant 回答显示最小反馈并提交安全载荷', () => {
  assert.match(source, /msg\.role === 'assistant' && !msg\.streaming/)
  assert.match(source, /v-if="msg\.answerRef"/)
  assert.match(source, /submitAnswerFeedback\(msg, 'HELPFUL'\)/)
  assert.match(source, /submitAnswerFeedback\(msg, 'NOT_HELPFUL'\)/)
  assert.match(source, /request\.post\('\/student\/tutor-answers\/feedback'/)
  assert.match(source, /answerRef: message\.answerRef/)
  assert.match(source, /rating === 'NOT_HELPFUL' \? \{ category: 'OTHER' \} : \{\}/)
  assert.match(source, /donePayload\.answerRef/)
  assert.match(source, /msg\.answerRef/)
})

test('V1/V2 feedback submissions attach a retry-stable Idempotency-Key, and V2 replaces with state version', () => {
  assert.match(source, /message\.feedbackRequest\?\.signature === signature/)
  assert.match(source, /crypto\.randomUUID\(\)/)
  assert.match(source, /'Idempotency-Key': idempotencyKey/)
  assert.match(v2Source, /message\.feedbackRequest\?\.signature === signature/)
  assert.match(v2Source, /'Idempotency-Key': idempotencyKey/)
  assert.match(v2Source, /expectedStateVersion: message\.feedback!\.stateVersion/)
})
