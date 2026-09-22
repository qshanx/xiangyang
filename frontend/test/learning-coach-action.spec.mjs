import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  createLearningCoachActionHttpAdapter,
  decodeLearningCoachTodayAction,
} from '../src/modules/learning-coach-action.ts'

const action = {
  actionRef: 'action-card:8',
  title: '用提公因式法完成两道同类题',
  description: '先写出公因式，再检查括号内各项。',
  status: 'needs_execution',
  scheduledForLocalDate: '2026-08-31',
  missedStreak: 3,
  reminder: '需要执行行动计划',
}

test('学习行动只接收服务端权威状态，并拒绝伪造提醒或额外状态', () => {
  assert.deepEqual(decodeLearningCoachTodayAction(action), action)
  assert.throws(() => decodeLearningCoachTodayAction({ ...action, missedStreak: 2, reminder: '需要执行行动计划' }), /learning_coach_action_invalid_response/)
  assert.throws(() => decodeLearningCoachTodayAction({ ...action, actionRef: '8' }), /learning_coach_action_invalid_response/)
  assert.throws(() => decodeLearningCoachTodayAction({ ...action, status: 'completed' }), /learning_coach_action_invalid_response/)
})

test('反思和行动完成以稳定引用与幂等键写入，不允许页面伪造行动状态', async () => {
  const calls = []
  const http = {
    async post(path, body, headers) {
      calls.push({ method: 'post', path, body, headers })
      return { data: { reflection: { reflectionRef: 'reflection-card:4', status: 'completed' }, action } }
    },
    async patch(path, body, headers) {
      calls.push({ method: 'patch', path, body, headers })
      return { data: { actionRef: 'action-card:8', status: 'completed', completedAt: '2026-08-31T08:00:00.000Z' } }
    },
  }
  const adapter = createLearningCoachActionHttpAdapter(http)
  const reflection = await adapter.submitReflection('learning-round:6', { learned: '我会提公因式。', uncertain: '符号容易漏。' }, 'reflection-key')
  const completion = await adapter.completeAction('action-card:8', 'completion-key')

  assert.equal(reflection.action.actionRef, 'action-card:8')
  assert.deepEqual(completion, { actionRef: 'action-card:8', status: 'completed', completedAt: '2026-08-31T08:00:00.000Z' })
  assert.deepEqual(calls, [
    { method: 'post', path: '/student/learning-rounds/6/reflection', body: { learned: '我会提公因式。', uncertain: '符号容易漏。' }, headers: { 'Idempotency-Key': 'reflection-key' } },
    { method: 'patch', path: '/student/coach-actions/8/complete', body: {}, headers: { 'Idempotency-Key': 'completion-key' } },
  ])
})

test('反思卡留在已完成学习轮次，今日学习首页不再塞入额外行动卡', () => {
  const coach = readFileSync(new URL('../src/views/student/AiTeacher.vue', import.meta.url), 'utf8')
  const dashboard = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')
  assert.match(coach, /submitLearningRoundReflection/)
  assert.match(coach, /learningCoachActionHttpAdapter\.submitReflection/)
  assert.doesNotMatch(dashboard, /todayPlan\.coachAction/)
  assert.doesNotMatch(dashboard, /learningCoachActionHttpAdapter\.completeAction/)
  assert.doesNotMatch(dashboard, /missedStreak\s*[+]=|reminder\s*=/)
})
