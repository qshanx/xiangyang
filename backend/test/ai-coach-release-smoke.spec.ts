import * as assert from 'node:assert/strict'
import { test } from 'node:test'
const { runAiCoachReleaseSmoke } = require('../scripts/run-ai-coach-release-smoke.js')

test('停用的发布验收不能发起注册或其他网络请求', async () => {
  let requests = 0
  await assert.rejects(() => runAiCoachReleaseSmoke({
    baseUrl: 'https://xiangyang.rippa.com',
    fetchImpl: async () => { requests += 1; throw new Error('unexpected network call') },
  }), /已停用自动注册账号/)
  assert.equal(requests, 0)
})
